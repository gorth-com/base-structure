# Shared modules

See [auth.md](auth.md) for SDK boundaries and breaking legacy removals.

| Module                     | Responsibility                                                                                                                                |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `modules/auth/client`      | Framework-independent request retry coordination and freshness decisions                                                                      |
| `modules/auth/server`      | Identity cache/validator, native-session grant guard, revocation predicate, origin checks, native SDK resource verification and signed logout |
| `modules/http` | HTTP transport exports and shared service errors |
| `utils/requester`         | `requester()` returns status, headers and parsed data. |
| `utils/transport`         | `transport()` returns the Web Response with its body unread. |
| `utils/error`, `utils/response` | HTTP error normalization and Web Response conversion                                                                                    |
| `modules/desktop`          | Framework-free RPC packets and shortcut validation; not an auth engine                                                                        |
| `modules/common`           | Supabase admin/client/realtime/upload helpers                                                                                                 |
| `modules/supabase/next`    | Supabase SSR integration                                                                                                                      |
| `modules/supabase/express` | Supabase server/client integration                                                                                                            |

All configuration, credentials, adapters, callbacks, runtime platform objects
and service destinations are supplied by the owning app. No module reads env,
connects to DB on import, creates a configured Better Auth instance, opens a
listener, or imports UI. Reusable contracts live in `src/utils/interface.ts`;
pure formatting lives in `src/utils/formatter.ts`. Internal module imports use
`@/` and async logic uses async/await with try/catch/finally.

### Modules promoted from apps and services

| Public subpath | Host integration |
| --- | --- |
| `modules/auth/client/session-retry`, `modules/auth/client/desktop-handoff` | Supply the native session reader and HTTP status extractor, or the handoff callbacks and app scheme. |
| `modules/auth/server/gorth-provider`, `modules/auth/server/diagnostics`, `modules/auth/server/session` | Supply issuer/client/resources/scopes, origin and session readers, and host error constructors. Keep framework server-only boundaries at the host entry. |
| `modules/auth/server/sso-userinfo`, `modules/auth/server/userinfo-reader`, `modules/auth/server/service-profile` | Select the cache behavior for the host and supply profile policy, transport or native errors as applicable. |
| `modules/auth/server/sso-directory` | Supply the issuer origin, environment, origin parser and native HTTP error constructor. Each client instance has its own cache. |
| `modules/auth/server/resource-jwt`, `modules/auth/server/resource-server`, `modules/auth/server/service-verification`, `modules/auth/server/machine-verification` | Supply native OAuth Provider metadata/challenge functions, the resource audience, and host scopes and directory bindings. Native Better Auth still verifies access tokens. |

HTTP callers retain injected runtime adapters (including desktop XHR) and do
not change QUIC/network settings. Caller mutations must opt into unsafe retries;
auth endpoints do not retry implicitly. Web Response conversion preserves
individual Set-Cookie, status and Location headers, and removes stale wire
encoding/length/hop-by-hop headers. Custom error mapping/notifications are app
callbacks, not UI package dependencies.

Desktop RPC still requires app-owned IPC sender/frame validation and trusted
preload transport. Shortcut policies/registration/persistence stay in the app.
Supabase credentials/RLS/ownership remain app responsibilities.

Use `bun run typecheck`, `bun run test`, `bun run test:types` and `bun run test:exports` before releasing. The app-owned Better Auth SDK peer and direct
import requirements are listed in auth.md. GitHub distribution remains private-to-npm;
pin consumers to a tested release commit/tag. No app dependency or DB/cloud state
is changed by building this package.

## Shared infrastructure extraction (M03–M10, M15–M20)

These are library mechanisms, not an application migration. Use the public
`@gorth-com/structure` subpaths after publishing/installing a new version.
Better Auth remains an external host peer; `cores/auth/*` remains blocked.

| Public entry                | API                                                                     | Host responsibilities                                                                                    |
| --------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `modules/auth/server`       | `createBearerVerifier`, `authFailure`, claim/continuity assertions      | Trusted issuer/JWKS/audience, scopes, client-to-app binding, revocation and local ACL                    |
| `modules/auth/server`       | `createOAuthProviderConfig`, `mapOAuthUserProfile`                      | Call native `genericOAuth`; create the auth instance, hooks, cookies, provider ID and app policy         |
| `modules/auth/server`       | `createUserInfoCache`, `oauthUserInfoSchema`                            | Inject loader/parser/admission predicate; own endpoint, transport and DB synchronization                 |
| `modules/auth/server`       | `createAtomicProofStorage`, existing proof/logout/revocation helpers    | Durable atomic expired-key replacement/insert-if-absent, SQL transactions, receipt persistence           |
| `modules/auth/server`       | `createMachineTokenRequest`, `parseMachineToken`                        | Supply credentials, scopes/resources and trusted token endpoint; execute the grant via bounded transport |
| `modules/http`              | `ServiceError`, `serviceFailure`                                        | Public error vocabulary; explicitly map other native/framework errors                                    |
| `modules/database`          | `parseDatabasePoolOptions`, `createDatabasePoolFactory`                 | Read env; cache, close and observe pools; own schema/migrations                                          |
| `modules/database/postgres` | `createPostgresPool`                                                    | Node-only explicit factory call; no eager connection on import                                           |
| `modules/desktop`           | `releaseVersion`, `isNewerRelease`, `parseRelease`, proxy schema/config | Artifact trust/signatures, download/install, OS state and credentials                                    |
| `modules/desktop`           | `resolveDesktopRpcPolicy`                                               | Forge/env/socket lifecycle, IPC origin/frame checks and renderer boundaries                              |
| `utils/formatter`           | `parseHttpEndpoint`, `parseByteCount`                                  | Destination allowlists and application-specific defaults |

```ts
import { genericOAuth } from "better-auth/plugins/generic-oauth";
import { createOAuthProviderConfig } from "@gorth-com/structure/modules/auth/server";

// All values/callbacks below come from the owning app's validated configuration.
const config = createOAuthProviderConfig({
  ...providerOptions,
  scopes: requestedScopes,
  resources: registeredResources,
});
const providerPlugin = genericOAuth({ config: [config] });
```

`createBearerVerifier` is JWT Bearer-only and rejects DPoP-bound grants. Use
the existing `createResourceAuth` with durable proof/revocation stores for DPoP.
Its `authorize` callback must still enforce the owning service's client/scope
binding and local status. `authFailure` projects safe codes/challenges, not raw
provider causes. `serviceFailure` omits validation input/custom messages.

`createUserInfoCache` adds typed profile parsing, expected-subject checking and
an injected admission predicate to the existing bounded/coalescing/fenced cache.
`createSessionGrantGuard` re-reads the app binding around native SDK operations;
`assertTokenContinuity` binds verified sub/sid to that local session. These helpers
do not implement refresh, account linking, user persistence or app authorization.

The replay adapter has no in-memory fallback. Its `reserve` callback must be
atomic across all deployment instances; tests using a fake store do not prove
production database atomicity. Rate-limit storage follows the same host-owned rule.

`createAtomicDpopReplayStore({ reserve })` accepts the native SDK reservation
directly. It preserves both `now` and `expiresAt` as Date values, so a durable SQL
adapter keeps the verifier's clock and transaction boundary. Duplicate reservations
return false; invalid input and storage failures fail closed. It does not verify
proofs or replace the native Better Auth DPoP verifier.

M16 implements data/protocol normalization only. No localized byte/date/name UI
formatter was moved from Primitive or an app. M19 exposes existing RPC option
validation; `.env.local` loading remains a host concern using the platform API.

Verification: `bun run typecheck`, `bun run test:types`, `bun run test`,
`bun run build`, then `bun run test:exports`. No install/publish/database command
is part of these checks. The Ably Spaces facade now follows its installed SDK's
named exports (`createSpacesClient`); that SDK no longer has a default export.
