import { AuthError } from "@/modules/auth/interface";
import type { AuthSessionBinding } from "@/modules/auth/server/interface";
import type { JWTPayload } from "jose";
import { z } from "zod";

export const authSubjectSchema = z.string().min(1).max(255);
/** Profile shape only. Status/roles and admission policy belong to the application. */
export const oauthUserInfoSchema = z.looseObject({
  sub: authSubjectSchema,
  email: z.string().optional(),
  name: z.string().nullable().optional(),
  email_verified: z.boolean().optional(),
  preferred_username: z.string().nullable().optional(),
  picture: z.string().nullable().optional(),
  status: z.string().optional(),
});
export type OAuthUserInfo = z.infer<typeof oauthUserInfoSchema>;

export interface AccessTokenClaimPolicy {
  requireSid?: boolean;
  maxLifetimeSeconds?: number;
}

/** Only call AFTER native SDK signature, issuer, audience, time and scope checks. */
export function assertAccessTokenClaims(
  claims: JWTPayload,
  policy: AccessTokenClaimPolicy = {},
): asserts claims is JWTPayload & { sub: string; iat: number; exp: number } {
  if (
    policy.maxLifetimeSeconds !== undefined &&
    (!Number.isSafeInteger(policy.maxLifetimeSeconds) || policy.maxLifetimeSeconds < 1)
  )
    throw new AuthError("invalid_configuration");
  if (
    !authSubjectSchema.safeParse(claims.sub).success ||
    !Number.isSafeInteger(claims.iat) ||
    !Number.isSafeInteger(claims.exp) ||
    claims.iat! < 0 ||
    claims.exp! <= claims.iat! ||
    (policy.maxLifetimeSeconds !== undefined &&
      claims.exp! - claims.iat! > policy.maxLifetimeSeconds) ||
    (policy.requireSid && claims.sid === undefined) ||
    (claims.sid !== undefined && !authSubjectSchema.safeParse(claims.sid).success)
  )
    throw new AuthError("rejected");
}

export function assertTokenContinuity(
  claims: Pick<JWTPayload, "sub"> & { sid?: unknown },
  binding: Pick<AuthSessionBinding, "subject" | "sid">,
): void {
  if (
    !authSubjectSchema.safeParse(binding.subject).success ||
    (binding.sid !== undefined && !authSubjectSchema.safeParse(binding.sid).success) ||
    claims.sub !== binding.subject ||
    claims.sid !== binding.sid
  )
    throw new AuthError("rejected");
}

export function assertSessionContinuity(
  before: Readonly<AuthSessionBinding>,
  after: Readonly<AuthSessionBinding>,
): void {
  for (const binding of [before, after]) {
    if (
      [binding.id, binding.userId, binding.subject].some(
        (value) => !authSubjectSchema.safeParse(value).success,
      ) ||
      (binding.sid !== undefined && !authSubjectSchema.safeParse(binding.sid).success)
    )
      throw new AuthError("rejected");
  }
  if (
    before.id !== after.id ||
    before.userId !== after.userId ||
    before.subject !== after.subject ||
    before.sid !== after.sid
  )
    throw new AuthError("rejected");
}

export function mapOAuthUserProfile(value: unknown) {
  const result = oauthUserInfoSchema.safeParse(value);
  if (!result.success) throw new AuthError("rejected");
  const profile = result.data;
  return {
    externalUserId: profile.sub,
    emailVerified: profile.email_verified === true,
    username: profile.preferred_username ?? null,
    image: profile.picture ?? undefined,
    ...(profile.status === undefined ? {} : { ssoStatus: profile.status }),
  };
}
