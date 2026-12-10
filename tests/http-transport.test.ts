import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { transport, createFetcher, toWebResponse } from "../src/modules/http/index";
import { requester } from "../src/utils/requester";
import { CallerError } from "../src/utils/error";
import { formatRequestUrl, readResponseBody } from "../src/utils/formatter";

test("URL helpers preserve base directories and repeated query parameters", () => {
  const url = formatRequestUrl(
    "/asset?tag=old",
    "https://EXAMPLE.test/api?ignore=1#ignore",
    { tag: "new", filter: [{ id: 1 }, { id: 2 }] },
  );
  assert.equal(url.origin + url.pathname, "https://example.test/api/asset");
  assert.deepEqual(url.searchParams.getAll("tag"), ["old", "new"]);
  assert.equal(url.searchParams.get("filter[0][id]"), "1");
  assert.equal(url.searchParams.get("filter[1][id]"), "2");
});

test("requester preserves status and headers when the caller accepts an error response", async () => {
  const options = {
    url: "https://service.test/health",
    customFetchImpl: async () => Response.json({ status: "unavailable" }, {
      status: 503,
      headers: { "retry-after": "30" },
    }),
  };
  await assert.rejects(requester(options), (error) =>
    error instanceof CallerError && error.status === 503);

  const response = await requester({ ...options, acceptStatus: () => true });
  assert.equal(response.status, 503);
  assert.equal(response.headers.get("retry-after"), "30");
  assert.deepEqual(response.data, { status: "unavailable" });
});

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


test("raw transport rejects invalid destinations and bounds response bytes", async () => {
  await assert.rejects(
    transport({
      url: "https://user@example.test/file",
      async customFetchImpl() {
        assert.fail("transport called for an invalid URL");
      },
    }),
    z.ZodError,
  );
  const response = await transport({
    url: "https://example.test/file",
    maxResponseBytes: 2,
    customFetchImpl: async () => new Response("abc"),
  });
  await assert.rejects(response.text(), { name: "RangeError" });
});

test("aborts before calling fetch", async () => {
  const controller = new AbortController();
  const reason = new Error("cancelled");
  const options = {
    url: "https://example.test/file",
    signal: controller.signal,
    timeout: 1000,
    async customFetchImpl() {
      assert.fail("fetch called for an aborted request");
    },
  };
  const request = transport(options);
  controller.abort(reason);
  await assert.rejects(request, (error) => error === reason);
  await assert.rejects(transport(options), (error) => error === reason);
});

test("rejects invalid response byte limits before calling fetch", async () => {
  for (const maxResponseBytes of [-1, 0.5, NaN, Infinity, 2 ** 53]) {
    await assert.rejects(
      transport({
        url: "https://example.test/file",
        maxResponseBytes,
        async customFetchImpl() {
          assert.fail("fetch called for an invalid response byte limit");
        },
      }),
      { name: "RangeError", message: "maxResponseBytes must be a non-negative safe integer" },
    );
  }

  const response = await transport({
    url: "https://example.test/file",
    maxResponseBytes: 0,
    customFetchImpl: async () => new Response(null, { status: 204 }),
  });
  assert.equal(response.status, 204);
});

test("forwards a readable request body without serializing it", async () => {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(Uint8Array.of(0, 255, 1));
      controller.close();
    },
  });
  const response = await transport({
    url: "https://example.test/file",
    body,
    async customFetchImpl(input, init) {
      assert.equal(init?.body, body);
      assert.equal(init?.method, "POST");
      const request = new Request(input, init);
      assert.deepEqual(new Uint8Array(await request.arrayBuffer()), Uint8Array.of(0, 255, 1));
      return new Response(null, { status: 202 });
    },
  });
  assert.equal(response.status, 202);
});

test("keeps the absolute URL and preserves repeated query keys", async () => {
  await transport({
    url: new URL("https://service.test/file?tag=first&tag=second"),
    baseURL: "https://configured.test/api",
    query: { tag: "third", filter: ["one", "two"] },
    async customFetchImpl(input) {
      const url = new URL(String(input));
      assert.equal(url.origin + url.pathname, "https://service.test/file");
      assert.deepEqual(url.searchParams.getAll("tag"), ["first", "second", "third"]);
      assert.deepEqual(url.searchParams.getAll("filter[]"), ["one", "two"]);
      return new Response(null, { status: 204 });
    },
  });

  await assert.rejects(
    transport({
      url: "https://service.test/file",
      baseURL: "file:///tmp/invalid-base",
      async customFetchImpl() {
        assert.fail("fetch called with an invalid base URL");
      },
    }),
    { name: "ZodError" },
  );
});

test("reads a response according to its selected body type", async () => {
  assert.deepEqual(await readResponseBody(Response.json({ ready: true }), "content-type"), { ready: true });
  assert.equal(await readResponseBody(new Response("0123"), "text"), "0123");
  const response = new Response("stream");
  assert.equal(await readResponseBody(response, "stream"), response.body);
  assert.equal(response.bodyUsed, false);
  assert.equal(await readResponseBody(new Response(null, { status: 204 }), "json"), null);
});
