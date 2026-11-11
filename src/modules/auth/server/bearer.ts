import { AuthError } from "@/modules/auth/interface";
import {
  assertAccessTokenClaims,
  type AccessTokenClaimPolicy,
} from "@/modules/auth/server/claims";
import { parseHttpEndpoint } from "@/utils/normalization";
import {
  isInsufficientScopeError,
  parseAccessTokenAuthorization,
  requestToResourceInput,
  verifyAccessTokenRequest,
  type VerifyAccessTokenOptions,
} from "better-auth/oauth2";
import type { JWTPayload } from "jose";

export interface AuthFailure {
  status: number;
  code: string;
  headers?: Record<string, string>;
}

export function normalizeAuthError(error: unknown): AuthError {
  if (error instanceof AuthError) return error;
  if (isInsufficientScopeError(error)) return new AuthError("forbidden");
  const value = error as { statusCode?: unknown; code?: unknown } | null;
  if (
    value?.statusCode === 401 ||
    (typeof value?.code === "string" &&
      /^(ERR_JWT|ERR_JWS|ERR_JOSE|ERR_JWKS_NO_MATCHING_KEY)/.test(value.code))
  )
    return new AuthError("rejected");
  if (value?.statusCode === 403) return new AuthError("forbidden");
  return new AuthError("unavailable");
}

/** Sanitized framework-neutral projection; never includes SDK/transport causes. */
export function authFailure(error: unknown): AuthFailure {
  if (isInsufficientScopeError(error))
    return {
      status: 403,
      code: "insufficient_scope",
      headers: { "WWW-Authenticate": 'Bearer error="insufficient_scope"' },
    };
  const failure = normalizeAuthError(error);
  if (failure.code === "rejected")
    return {
      status: 401,
      code: "invalid_access_token",
      headers: { "WWW-Authenticate": 'Bearer error="invalid_token"' },
    };
  if (failure.code === "forbidden") return { status: 403, code: "forbidden" };
  return { status: 503, code: "auth_unavailable" };
}

export interface BearerVerifierOptions {
  verification: VerifyAccessTokenOptions;
  claims?: AccessTokenClaimPolicy;
  allowLoopbackHttp?: boolean;
  authorize?(claims: JWTPayload, request: Request): void | Promise<void>;
}

/** JWT Bearer-only APIs. Use createResourceAuth with durable proof storage for DPoP. */
export function createBearerVerifier(options: BearerVerifierOptions) {
  const { verification } = options;
  try {
    if (!verification.jwksUrl || verification.remoteVerify) throw new Error();
    parseHttpEndpoint(verification.jwksUrl, {
      allowLoopbackHttp: options.allowLoopbackHttp,
    });
    for (const value of [
      verification.verifyOptions.issuer,
      verification.verifyOptions.audience,
    ]) {
      const values = Array.isArray(value) ? value : [value];
      if (!values.length || values.some((v) => typeof v !== "string" || !v))
        throw new Error();
    }
    const algorithms = verification.verifyOptions.algorithms ?? [
      "RS256",
      "ES256",
      "EdDSA",
    ];
    if (
      !algorithms.length ||
      algorithms.some((a) => !["RS256", "ES256", "EdDSA"].includes(a))
    )
      throw new Error();
  } catch {
    throw new AuthError("invalid_configuration");
  }
  // Snapshot mutable host options so later changes cannot weaken verification.
  const native: VerifyAccessTokenOptions = {
    ...verification,
    requiredScopes: verification.requiredScopes && [...verification.requiredScopes],
    verifyOptions: {
      ...verification.verifyOptions,
      typ: "at+jwt",
      issuer: Array.isArray(verification.verifyOptions.issuer)
        ? [...verification.verifyOptions.issuer]
        : verification.verifyOptions.issuer,
      audience: Array.isArray(verification.verifyOptions.audience)
        ? [...verification.verifyOptions.audience]
        : verification.verifyOptions.audience,
      algorithms: [
        ...(verification.verifyOptions.algorithms ?? ["RS256", "ES256", "EdDSA"]),
      ],
      requiredClaims: [
        ...new Set([
          ...(verification.verifyOptions.requiredClaims ?? []),
          "iss",
          "aud",
          "sub",
          "iat",
          "exp",
        ]),
      ],
    },
  };
  return async function verify(request: Request) {
    try {
      const input = requestToResourceInput(request);
      const authorization = parseAccessTokenAuthorization(input.authorizationHeader);
      if (
        authorization?.scheme !== "Bearer" ||
        !input.authorizationHeader ||
        !/^Bearer [^\s]+$/i.test(input.authorizationHeader)
      )
        throw new AuthError("rejected");
      input.authorizationHeader = "Bearer " + authorization.token;
      const claims = await verifyAccessTokenRequest(input, native);
      assertAccessTokenClaims(claims, options.claims);
      await options.authorize?.(claims, request);
      return claims;
    } catch (error) {
      // Keep the SDK's typed scope error so the adapter can issue RFC 6750's challenge.
      if (isInsufficientScopeError(error)) throw error;
      throw normalizeAuthError(error);
    }
  };
}
