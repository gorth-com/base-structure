import { AuthError } from "@/modules/auth/interface";
import { createIdentityCache } from "@/modules/auth/server/identity-cache";
import { oauthUserInfoSchema, type OAuthUserInfo } from "@/modules/auth/server/claims";
import type { IdentityCacheOptions, IdentityCacheInput } from "@/modules/auth/server/interface";

export interface UserInfoCacheOptions<Profile extends { sub: string }> extends Omit<
  IdentityCacheOptions<Profile>,
  "load"
> {
  load(credential: string): Promise<unknown>;
  parse(value: unknown): Profile;
  allowed?(profile: Profile): boolean | Promise<boolean>;
}

export function createUserInfoCache<Profile extends { sub: string } = OAuthUserInfo>(
  options: UserInfoCacheOptions<Profile>,
) {
  const cache = createIdentityCache<Readonly<Profile>>({
    ...options,
    async load(credential) {
      const raw = await options.load(credential);
      let profile: Profile;
      try {
        profile = options.parse(raw);
        if (!oauthUserInfoSchema.shape.sub.safeParse(profile.sub).success)
          throw new Error();
      } catch {
        throw new AuthError("rejected");
      }
      if (options.allowed && !(await options.allowed(profile)))
        throw new AuthError("forbidden");
      return Object.freeze(profile);
    },
  });
  return {
    ...cache,
    async get(
      credential: string,
      input: IdentityCacheInput & { subject?: string } = {},
    ) {
      const profile = await cache.get(credential, input);
      if (input.subject !== undefined && profile.sub !== input.subject)
        throw new AuthError("rejected");
      return profile;
    },
  };
}
