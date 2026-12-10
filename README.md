# @gorth-com/structure

TypeScript infrastructure for HTTP clients, authentication coordination,
Supabase, and database integrations in the **gorth-io** ecosystem.

| Includes                                    | Public imports                             |
| ------------------------------------------- | ------------------------------------------ |
| HTTP callers, fetchers, and responses       | `@gorth-com/structure/modules/http`        |
| Authentication retry and freshness policies | `@gorth-com/structure/modules/auth/client` |
| Server authentication infrastructure        | `@gorth-com/structure/modules/auth/server` |
| Desktop infrastructure                      | `@gorth-com/structure/modules/desktop`     |
| Better Fetch, Zod, Supabase, and database SDKs | `@gorth-com/structure/cores/*`          |

## Installation

Use Node.js 24 and install from the npm registry with Bun:

```bash
bun add @gorth-com/structure
```

Example dependency declaration (`0.0.0` is a demo version; replace it with an available release):

```json
{
  "dependencies": {
    "@gorth-com/structure": "0.0.0"
  }
}
```

## Usage

Import the public entrypoint for the integration you need:

```ts
import { requester } from "@gorth-com/structure/utils/requester";
import { z } from "@gorth-com/structure/cores/zod";

const User = z.object({ id: z.string(), name: z.string() });

export async function getUser(url: string) {
  const { data } = await requester({ url, credentials: "include" });
  return User.parse(data);
}
```

Each application supplies its own URLs, credentials, database connections, and
authentication configuration. Import only the entrypoints suitable for your
runtime; keep server credentials and database operations outside browser code.

Structure exposes the Better Fetch SDK at `@gorth-com/structure/cores/better-fetch`.
Import URL utilities from `@gorth-com/structure/cores/ufo` and `filesize` from
`@gorth-com/structure/cores/filesize`.
For proxy requests, use `transport(options)` or `createFetcher(defaults)`
to receive the native `Response`. Use `redirect: "manual"` to receive upstream
redirects and `maxResponseBytes` to limit the streamed response body. Inspect
`response.ok` before reading the body when the operation requires success.

## Authentication

Better Auth owns login, OAuth, sessions, token encryption, and renewal. Structure
provides SDK exports and small reusable infrastructure helpers, including
request retry coordination and freshness policies. It does not replace the
authentication provider or create a configured auth instance for your app.

See the [authentication guide](https://github.com/gorth-io/base-structure/blob/main/docs/auth.md)
and [public module inventory](https://github.com/gorth-io/base-structure/blob/main/docs/modules.md)
for integration details and migration notes.

No application configuration, env reads, API keys, database connection or
configured auth instance belongs in this package.

## Development

```bash
bun install --frozen-lockfile
bun run build
bun run typecheck
bun run test
bun run test:types
bun run test:exports
```

## Related packages

- [@gorth-com/primitive](https://www.npmjs.com/package/@gorth-com/primitive): React UI, themes, and application components.
- [@gorth-com/principle](https://www.npmjs.com/package/@gorth-com/principle): backend middleware and server integrations.
