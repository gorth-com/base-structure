import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { callResponse, createCaller, createFetcher, toWebResponse } from "../src/modules/http/index";

test("raw fetch preserves the signed URL, binary body and response status", async () => {
  const url = "https://media.test/bucket/a%2Fb?key=a%2fb&name=a+b";
  const body = Uint8Array.of(0, 255, 1);
  const fetcher = createFetcher({
    credentials: "omit",
    headers: { Authorization: "Bearer fixture-only" },
    redirect: "manual",
    async customFetchImpl(input, init) {
      assert.equal(String(input), url);
      assert.equal(init?.credentials, "omit");
      assert.equal(init?.redirect, "manual");
      assert.equal(new Headers(init?.headers).get("authorization"), "Bearer fixture-only");
      return new Response(body, {
        status: 307,
        headers: [
          ["location", "/new"],
          ["set-cookie", "first=one"],
          ["set-cookie", "second=two"],
          ["connection", "x-hop"],
          ["x-hop", "remove"],
        ],
      });
    },
  });
  const upstream = await fetcher({ url });
  assert.equal(upstream.status, 307);
  assert.equal(upstream.bodyUsed, false);
  const response = toWebResponse(upstream);
  assert.equal(response.status, 307);
  assert.equal(response.headers.get("location"), "/new");
  assert.deepEqual(response.headers.getSetCookie(), ["first=one", "second=two"]);
  assert.equal(response.headers.has("x-hop"), false);
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), body);
});

test("caller retries safe requests only and validates the unwrapped response", async () => {
  let attempts = 0;
  let refreshes = 0;
  const { http } = createCaller({
    defaults: {
      baseURL: "https://example.test/internal",
      async customFetchImpl(input) {
        assert.equal(new URL(String(input)).pathname, "/internal/user");
        if (++attempts === 2) return Response.json({ data: { id: "123" } });
        return Response.json({ error: "private-upstream-error" }, { status: 401 });
      },
    },
    async refresh() {
      refreshes++;
      return true;
    },
  });
  assert.deepEqual(
    await http.get("/user", { schema: z.object({ id: z.string() }) }),
    { id: "123" },
  );
  await assert.rejects(http.post("/user", { id: "123" }), {
    message: "Request failed",
    status: 401,
  });
  assert.equal(attempts, 3);
  assert.equal(refreshes, 1);
});

test("raw transport rejects invalid destinations and bounds response bytes", async () => {
  await assert.rejects(
    callResponse({
      url: "https://user@example.test/file",
      async customFetchImpl() {
        assert.fail("transport called for an invalid URL");
      },
    }),
    z.ZodError,
  );
  const response = await callResponse({
    url: "https://example.test/file",
    maxResponseBytes: 2,
    customFetchImpl: async () => new Response("abc"),
  });
  await assert.rejects(response.text(), { name: "RangeError" });
});
