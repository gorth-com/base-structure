import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const entries = {
  "modules/auth/server": [
    "createBearerVerifier",
    "createOAuthProviderConfig",
    "createUserInfoCache",
    "createAtomicProofStorage",
    "createAtomicDpopReplayStore",
    "createMachineTokenRequest",
  ],
  "cores/better-fetch": ["betterFetch", "createFetch"],
  "cores/filesize": ["filesize", "partial"],
  "cores/ufo": ["withTrailingSlash", "withoutTrailingSlash"],
  "utils/transport": ["transport"],
  "utils/requester": ["requester", "createFetcher"],
  "modules/http": [
    "transport",
    "createFetcher",
    "toWebResponse",
    "serviceFailure",
    "ServiceError",
  ],
  "modules/database": ["createDatabasePoolFactory", "parseDatabasePoolOptions"],
  "modules/database/postgres": ["createPostgresPool"],
  "modules/desktop": ["parseRelease", "electronProxyConfig", "resolveDesktopRpcPolicy"],
  "utils/formatter": [
    "parseHttpEndpoint",
    "parseByteCount",
    "formatRequestUrl",
    "readResponseBody",
    "limitResponseBytes",
    "unwrapResponseData",
  ],
};
for (const [entry, names] of Object.entries(entries)) {
  test(`published ESM/CJS entry ${entry}`, async () => {
    const esm = await import(`@gorth-com/structure/${entry}`);
    const cjs = require(`@gorth-com/structure/${entry}`);
    for (const name of names) {
      assert.equal(typeof esm[name], "function", `ESM ${name}`);
      assert.equal(typeof cjs[name], "function", `CJS ${name}`);
    }
  });
}
test("filesize core exposes the upstream byte formatter", async () => {
  const { filesize } = await import("@gorth-com/structure/cores/filesize");
  assert.equal(filesize(1024, { standard: "jedec" }), "1 KB");
});
test("the native Better Auth SDK stays external and blocked barrels remain blocked", async () => {
  const manifest = JSON.parse(
    readFileSync(new URL("../package.json", import.meta.url), "utf8"),
  );
  assert.equal(manifest.exports["./cores/auth"], null);
  assert.equal(manifest.exports["./cores/auth/*"], null);
  assert.equal(manifest.dependencies["better-auth"], undefined);
  assert.equal(typeof manifest.peerDependencies["better-auth"], "string");
  const verifier = readFileSync(new URL("../dist/modules/auth/server/bearer.js", import.meta.url), "utf8");
  assert.match(verifier, /from\s*["']better-auth\/oauth2["']/);
  await assert.rejects(import("@gorth-com/structure/cores/auth/client"), { code: "ERR_PACKAGE_PATH_NOT_EXPORTED" });
});
