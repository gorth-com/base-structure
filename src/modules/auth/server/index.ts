export { AuthError } from "@/modules/auth/interface";
export {
  assertMutationOrigin,
  authCookieOptions,
  createAuthFreshnessPolicy,
  createAuthPolicy,
  resolveReturnPath,
} from "@/modules/auth/policy";
export { fingerprintAuthValue } from "@/modules/auth/server/crypto";
export { createLogoutVerifier } from "@/modules/auth/server/logout";
export { createProofReplayStore } from "@/modules/auth/server/proof";
export { createResourceAuth } from "@/modules/auth/server/resource";
export { createIdentityCache } from "@/modules/auth/server/identity-cache";
export { createOAuthIdentityValidator } from "@/modules/auth/server/identity";
export { createSessionGrantGuard } from "@/modules/auth/server/grant-guard";
export { matchesAuthRevocation } from "@/modules/auth/server/revocation";
export type {
  AuthErrorCode,
  AuthIdentity,
  AuthPolicy,
  AuthFreshness,
  AuthFreshnessInput,
} from "@/utils/interface";
export type {
  AuthCookieInput,
  VerifiedLogout,
  LogoutStorage,
  LogoutVerifierOptions,
  ProofStorage,
  ResourceAuthOptions,
  IdentityCacheOptions,
  IdentityCacheInput,
  OAuthIdentityValidatorOptions,
  AuthSessionBinding,
  SessionGrantGuardOptions,
  AuthRevocation,
  AuthRevocationIdentity,
  ServiceAccess,
  AuthContext,
  Session,
  SessionWithAppCredentials,
  ApiAuthContext,
  AppSessionCredentials,
} from "@/modules/auth/server/interface";
export {
  createBearerVerifier,
  authFailure,
  normalizeAuthError,
} from "@/modules/auth/server/bearer";
export type { BearerVerifierOptions, AuthFailure } from "@/modules/auth/server/bearer";
export {
  authSubjectSchema,
  oauthUserInfoSchema,
  assertAccessTokenClaims,
  assertTokenContinuity,
  assertSessionContinuity,
  mapOAuthUserProfile,
} from "@/modules/auth/server/claims";
export type {
  OAuthUserInfo,
  AccessTokenClaimPolicy,
} from "@/modules/auth/server/claims";
export { createOAuthProviderConfig } from "@/modules/auth/server/provider";
export type { OAuthProviderConfigOptions } from "@/modules/auth/server/provider";
export { createUserInfoCache } from "@/modules/auth/server/user-info";
export type { UserInfoCacheOptions } from "@/modules/auth/server/user-info";
export { createAtomicProofStorage, createAtomicDpopReplayStore } from "@/modules/auth/server/proof";
export type {
  AtomicProofReservation,
  AtomicProofStorageOptions,
  AtomicDpopReplayStoreOptions,
} from "@/modules/auth/server/proof";
export {
  createMachineTokenRequest,
  parseMachineToken,
  machineTokenSchema,
} from "@/modules/auth/server/machine";
export type {
  MachineTokenRequestOptions,
  MachineToken,
} from "@/modules/auth/server/machine";
