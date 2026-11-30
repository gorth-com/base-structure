import { createIdentityCache } from "./identity-cache";

// Only coalesce simultaneous checks. A sensitive request still checks SSO directly.
export function createSsoUserInfoReader(
  load: (accessToken: string) => Promise<Record<string, unknown>>,
) {
  const identity = createIdentityCache<Readonly<Record<string, unknown>>>({
    maxAgeMs: 0,
    capacity: 512,
    load: async (accessToken) => Object.freeze(await load(accessToken)),
  });
  return (accessToken: string) => identity.get(accessToken, { fresh: true });
}
