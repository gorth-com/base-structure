import { AuthError } from "../interface";
import { createAuthPolicy } from "../policy";
import { createUserInfoCache } from "./user-info";

// Structure owns caching and logout fences. The app supplies profile validation.
export function createSsoUserInfoCache<Profile extends { sub: string }>({
  authUrl,
  parse,
  allowed,
  loadProfile,
}: {
  authUrl: string | undefined;
  parse: (value: unknown) => Profile;
  allowed: (profile: Profile) => boolean;
  loadProfile: (
    url: URL,
    accessToken: string,
  ) => Promise<{ status: number; data: unknown }>;
}) {
  return createUserInfoCache<Profile>({
    maxAgeMs: createAuthPolicy().identityMaxAgeMs,
    capacity: 512,
    now: () => Date.now(),
    parse,
    allowed,
    async load(accessToken) {
      if (!authUrl) throw new AuthError("invalid_configuration");
      let response;
      try {
        response = await loadProfile(
          new URL("/auth/oauth2/userinfo", authUrl),
          accessToken,
        );
      } catch {
        throw new AuthError("unavailable");
      }
      if (response.status !== 200)
        throw new AuthError(
          response.status === 401 || response.status === 403
            ? "rejected"
            : "unavailable",
        );
      return response.data;
    },
  });
}
