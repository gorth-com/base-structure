import assert from "node:assert/strict";
import { test } from "node:test";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import {
  AuthError,
  authFailure,
  createBearerVerifier,
  createOAuthProviderConfig,
  mapOAuthUserProfile,
  createUserInfoCache,
  oauthUserInfoSchema,
  createAtomicProofStorage,
  createAtomicDpopReplayStore,
  createSessionGrantGuard,
  assertTokenContinuity,
  createMachineTokenRequest,
  parseMachineToken,
} from "../src/modules/auth/server/index.ts";
import {
  createDatabasePoolFactory,
  parseDatabasePoolOptions,
} from "../src/modules/database/index.ts";
import {
  electronProxyConfig,
  proxySettingsSchema,
  parseRelease,
  releaseVersion,
  isNewerRelease,
  resolveDesktopRpcPolicy,
} from "../src/modules/desktop/index.ts";
import {
  parseHttpEndpoint,
  parseByteCount,
  parseEpochMilliseconds,
} from "../src/utils/normalization.ts";
import { ServiceError, serviceFailure } from "../src/modules/http/failure.ts";
import { z } from "zod";

const key = await generateKeyPair("RS256");
test("native DPoP reservations retain SDK timestamps and durable duplicate rejection", async () => {
  const input = { key: "proof", now: new Date(1000), expiresAt: new Date(2000) };
  let seen: unknown;
  let claimed = false;
  const store = createAtomicDpopReplayStore({
    async reserve(reservation) {
      seen = reservation;
      if (claimed) return false;
      claimed = true;
      return true;
    },
  });
  assert.equal(await store.reserve(input), true);
  assert.equal(seen, input);
  assert.equal(await store.reserve(input), false);
  await assert.rejects(async () => await store.reserve({ ...input, expiresAt: input.now }), { code: "rejected" });
  const failed = createAtomicDpopReplayStore({ reserve: async () => { throw new Error("private DB cause"); } });
  await assert.rejects(async () => await failed.reserve(input), { code: "unavailable" });
});
const publicKey = { ...(await exportJWK(key.publicKey)), kid: "test", alg: "RS256" };
const issuer = "https://identity.example.test/auth",
  audience = "https://resource.example.test";
function verifier(path: string, extra = {}) {
  return createBearerVerifier({
    verification: {
      jwksUrl: issuer + path,
      verifyOptions: { issuer, audience, maxTokenAge: 600 },
      requiredScopes: ["read"],
    },
    claims: { maxLifetimeSeconds: 600 },
    ...extra,
  });
}
async function token(claims = {}, privateKey = key.privateKey) {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ sub: "subject", sid: "session", scope: "read", ...claims })
    .setProtectedHeader({ alg: "RS256", typ: "at+jwt", kid: "test" })
    .setIssuer(issuer)
    .setAudience((claims as { aud?: string }).aud ?? audience)
    .setIssuedAt(now)
    .setExpirationTime(now + 300)
    .sign(privateKey);
}
function request(value: string, scheme = "Bearer") {
  return new Request(audience + "/item", {
    headers: { authorization: scheme + " " + value },
  });
}
function authCode(code: string) {
  return (error: unknown) => error instanceof AuthError && error.code === code;
}

test("native SDK verifies signatures, audience, scopes and Bearer scheme", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ keys: [publicKey] }));
  let authorized = 0;
  const verify = verifier("/jwks-valid", {
    authorize() {
      authorized++;
    },
  });
  assert.equal((await verify(request(await token(), "bearer"))).sub, "subject");
  assert.equal(authorized, 1);
  const otherKey = await generateKeyPair("RS256");
  await assert.rejects(
    verify(request(await token({}, otherKey.privateKey))),
    authCode("rejected"),
  );
  await assert.rejects(
    verify(request(await token({ aud: "https://wrong.example.test" }))),
    authCode("rejected"),
  );
  const scopeFailure = await verify(request(await token({ scope: "write" }))).then(
    () => assert.fail("Expected insufficient scope"),
    (error) => authFailure(error),
  );
  assert.equal(scopeFailure.status, 403);
  assert.equal(
    scopeFailure.headers?.["WWW-Authenticate"],
    'Bearer error="insufficient_scope"',
  );
  await assert.rejects(verify(request(await token(), "DPoP")), authCode("rejected"));
  await assert.rejects(
    verify(request(await token({ cnf: { jkt: "proof-bound" } }))),
    authCode("rejected"),
  );
  assert.equal(authorized, 1);
});

test("JWKS outages fail unavailable and do not become logout/credential disclosure", async (t) => {
  t.mock.method(globalThis, "fetch", async () => {
    throw new Error("private upstream details");
  });
  const failure = await verifier("/jwks-offline")(request(await token())).catch(
    (error) => authFailure(error),
  );
  assert.deepEqual(failure, { status: 503, code: "auth_unavailable" });
  assert.equal(JSON.stringify(failure).includes("private"), false);
});

test("Bearer configuration and claim policy cannot silently relax algorithm/lifetime requirements", async (t) => {
  assert.throws(
    () =>
      createBearerVerifier({
        verification: {
          jwksUrl: "http://remote.test/jwks",
          verifyOptions: { issuer, audience },
        },
      }),
    authCode("invalid_configuration"),
  );
  t.mock.method(globalThis, "fetch", async () => Response.json({ keys: [publicKey] }));
  await assert.rejects(
    verifier("/jwks-lifetime", { claims: { maxLifetimeSeconds: 30 } })(
      request(await token()),
    ),
    authCode("rejected"),
  );
  assert.throws(
    () =>
      assertTokenContinuity(
        { sub: "subject", sid: "another" },
        { subject: "subject", sid: "session" },
      ),
    authCode("rejected"),
  );
});

test("native OAuth options preserve repeated resources, PKCE and verified identity mapping", () => {
  const options = createOAuthProviderConfig({
    providerId: "example",
    clientId: "client",
    discoveryUrl: issuer + "/discovery",
    authorizationUrl: issuer + "/authorize",
    scopes: ["openid", "profile"],
    resources: [audience, "https://second.example.test", audience],
  });
  assert.deepEqual(new URL(options.authorizationUrl!).searchParams.getAll("resource"), [
    audience,
    "https://second.example.test",
  ]);
  assert.equal(options.pkce, true);
  assert.equal(options.requireIdTokenVerification, true);
  assert.deepEqual(
    mapOAuthUserProfile({ sub: "subject", email_verified: true, role: "admin" }),
    {
      externalUserId: "subject",
      emailVerified: true,
      username: null,
      image: undefined,
    },
  );
  assert.throws(() => mapOAuthUserProfile({ sub: undefined }), authCode("rejected"));
  assert.throws(
    () =>
      createOAuthProviderConfig({
        providerId: "example",
        clientId: "client",
        discoveryUrl: "https://user:secret@remote.test",
        scopes: [],
      }),
    authCode("invalid_configuration"),
  );
});

test("UserInfo cache coalesces but checks the expected subject and app admission policy", async () => {
  let calls = 0;
  const cache = createUserInfoCache({
    load: async () => {
      calls++;
      return { sub: "subject", status: "active" };
    },
    parse: (value) => oauthUserInfoSchema.parse(value),
    allowed: (profile) => profile.status === "active",
  });
  const values = await Promise.all([cache.get("credential"), cache.get("credential")]);
  assert.equal(calls, 1);
  assert.equal(Object.isFrozen(values[0]), true);
  await assert.rejects(
    cache.get("credential", { subject: "other" }),
    authCode("rejected"),
  );
  await cache.forget("credential");
  await cache.get("credential");
  assert.equal(calls, 2);
  const denied = createUserInfoCache({
    load: async () => ({ sub: "subject", status: "blocked" }),
    parse: (value) => oauthUserInfoSchema.parse(value),
    allowed: () => false,
  });
  await assert.rejects(denied.get("credential"), authCode("forbidden"));
});

test("clearing identity freshness fences an in-flight UserInfo response", async () => {
  let complete!: (value: unknown) => void;
  let started!: () => void;
  const loading = new Promise<void>((resolve) => {
    started = resolve;
  });
  const cache = createUserInfoCache({
    load: () => {
      started();
      return new Promise((resolve) => {
        complete = resolve;
      });
    },
    parse: (value) => oauthUserInfoSchema.parse(value),
  });
  const value = cache.get("credential");
  await loading;
  cache.clear();
  complete({ sub: "subject" });
  await assert.rejects(value, authCode("rejected"));
});

test("session grant guard rejects replacement/logout racing an SDK operation", async () => {
  let id = "session";
  const guard = createSessionGrantGuard({
    now: () => 100,
    read: async () => ({
      id,
      userId: "local",
      subject: "subject",
      sid: "provider-session",
      expiresAt: 200,
    }),
    assertAllowed: async () => {},
  });
  assert.equal(await guard.run(async () => "result"), "result");
  await assert.rejects(
    guard.run(async () => {
      id = "replacement";
      return "late-token";
    }),
    authCode("rejected"),
  );
});

test("proof adapter delegates atomic reservation and fails closed on storage errors", async () => {
  const consumed = new Set<string>();
  const store = createAtomicProofStorage({
    now: () => 100,
    reserve: async ({ key }) => {
      if (consumed.has(key)) return false;
      consumed.add(key);
      return true;
    },
  });
  assert.deepEqual(
    await Promise.all([store.consume("proof", 200), store.consume("proof", 200)]),
    [true, false],
  );
  await assert.rejects(store.consume("expired", 100), authCode("rejected"));
  const unavailable = createAtomicProofStorage({
    now: () => 100,
    reserve: async () => {
      throw new Error("DB connection secret");
    },
  });
  await assert.rejects(unavailable.consume("proof", 200), authCode("unavailable"));
});

test("pool options are validated without connecting, env reads or leaking connection input", () => {
  const inputs: unknown[] = [];
  const factory = createDatabasePoolFactory((options) => {
    inputs.push(options);
    return { end() {} };
  });
  factory({ connectionString: "postgres://local.test/database", max: "7" });
  assert.deepEqual(inputs, [
    { connectionString: "postgres://local.test/database", max: 7 },
  ]);
  for (const max of ["2bad", 0, -1, NaN])
    assert.throws(() =>
      parseDatabasePoolOptions({
        connectionString: "postgres://local.test/database",
        max,
      }),
    );
  assert.throws(
    () => parseDatabasePoolOptions({ connectionString: "secret-invalid-value" }),
    (error) => error instanceof TypeError && !error.message.includes("secret"),
  );
});

test("stable release parsing rejects downgrades, prereleases and incompatible update artifacts", () => {
  assert.equal(releaseVersion("v1.2.3+build.7"), "1.2.3");
  assert.equal(releaseVersion("1.2.3-alpha.1"), undefined);
  assert.equal(releaseVersion("1.2.3+.."), undefined);
  assert.equal(isNewerRelease("2.0.0", "1.99.99"), true);
  assert.equal(isNewerRelease("1.2.3", "1.2.3"), false);
  const release = {
    tag_name: "v2.0.0",
    draft: false,
    prerelease: false,
    assets: [{ name: "app-mac-arm64.zip" }],
  };
  assert.equal(parseRelease(release, "darwin", "arm64"), "2.0.0");
  assert.throws(() => parseRelease(release, "darwin", "x64"));
  assert.throws(() =>
    parseRelease({ ...release, assets: [{ name: "app-x64.exe" }] }, "win32", "x64"),
  );
});

test("proxy serialization and desktop startup policy reject injected rules and paths", () => {
  assert.equal(
    proxySettingsSchema.safeParse({ mode: "http", host: "host;evil", port: 80 })
      .success,
    false,
  );
  assert.equal(
    electronProxyConfig({ mode: "socks5", host: "[::1]", port: 1080 }).proxyRules,
    "socks5://[::1]:1080",
  );
  assert.throws(() => resolveDesktopRpcPolicy({ endpoint: "/trpc?unsafe" }));
  assert.throws(() => resolveDesktopRpcPolicy({ maxBodyBytes: -1 }));
  assert.equal(resolveDesktopRpcPolicy().endpoint, "/trpc");
});

test("pure endpoint/byte/time normalization rejects unsafe or ambiguous input", () => {
  assert.equal(
    parseHttpEndpoint("http://127.0.0.1:1234", { allowLoopbackHttp: true }).hostname,
    "127.0.0.1",
  );
  for (const value of [
    "http://remote.test",
    "https://user:secret@remote.test",
    "https://remote.test/#fragment",
  ])
    assert.throws(() => parseHttpEndpoint(value));
  assert.equal(parseByteCount("2048"), 2048);
  assert.throws(() => parseByteCount("2MB"));
  assert.throws(() => parseEpochMilliseconds("invalid date"));
});

test("machine grants use the native SDK and transport-neutral DTOs reject malformed responses", async () => {
  const grant = await createMachineTokenRequest({
    tokenEndpoint: issuer + "/token",
    clientId: "fixture-client",
    clientSecret: "fixture-secret",
    method: "client_secret_basic",
    scopes: ["service:read"],
    resources: [audience, "https://second.example.test"],
  });
  assert.equal(grant.body.get("grant_type"), "client_credentials");
  assert.deepEqual(grant.body.getAll("resource"), [
    audience,
    "https://second.example.test",
  ]);
  assert.match(grant.headers.Authorization ?? grant.headers.authorization, /^Basic /);
  assert.equal(grant.redirect, "error");
  assert.equal(
    parseMachineToken({ access_token: "fixture", token_type: "Bearer", expires_in: 60 })
      .expires_in,
    60,
  );
  assert.throws(
    () =>
      parseMachineToken({
        access_token: "fixture",
        token_type: "DPoP",
        expires_in: -1,
      }),
    authCode("rejected"),
  );
});

test("error contracts omit SQL causes, validation input and custom messages", () => {
  assert.deepEqual(serviceFailure(new ServiceError("missing_item", 404)), {
    status: 404,
    code: "missing_item",
  });
  const result = z.object({ count: z.number() }).safeParse({ count: "private-input" });
  const failure = serviceFailure(result.error);
  assert.equal(failure?.status, 400);
  assert.equal(JSON.stringify(failure).includes("private-input"), false);
  assert.equal(serviceFailure(new Error("DB credentials")), undefined);
});
