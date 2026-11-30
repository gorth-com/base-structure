import type { VerifyAccessTokenOptions } from "better-auth/oauth2";

export function resourceJwtOptions(
  issuer: string,
  audience: string,
  policy: {
    requiredClaims: string[];
    maxTokenAge: number;
    clockTolerance?: number;
  },
): VerifyAccessTokenOptions["verifyOptions"] {
  return {
    ...policy,
    issuer,
    audience,
    typ: "at+jwt",
    algorithms: ["RS256", "ES256", "EdDSA"],
  };
}
