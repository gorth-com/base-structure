import type {
  ResourceRequestInput,
  VerifyAccessTokenRequestOptions,
} from "better-auth/oauth2";
import type { JWTPayload, JWTVerifyGetKey } from "jose";
import type { BetterAuthOptions } from "better-auth";
import type { AuthPolicy } from "@/utils/interface";

export interface AuthCookieInput {
  secure: boolean;
  maxAgeSeconds: number;
  path?: string;
}

export interface VerifiedLogout {
  jti: string;
  subject?: string;
  sid?: string;
  issuedAt: number;
  receiptExpiresAt: number;
  revokeUntil: number;
}

export interface LogoutStorage {
  /** One transaction: deduplicate jti, persist revocation, invalidate matching sessions.
   * When both sid/sub exist, match BOTH. Subject-only markers apply to sessions
   * created at/before the end of issuedAt's second (JWT iat has second precision).
   * Fence insert/replace to prevent refresh resurrection.
   */
  apply(logout: VerifiedLogout): Promise<boolean>;
  isRevoked(input: {
    subject: string;
    sid?: string;
    issuedAt: number;
    now: number;
  }): Promise<boolean>;
}

export interface ProofStorage {
  /** Atomic insert-if-absent; a live replay key must never be overwritten. */
  consume(key: string, expiresAt: number): Promise<boolean>;
}

export interface LogoutVerifierOptions {
  issuer: string;
  clientId: string;
  getVerificationKey(): Promise<JWTVerifyGetKey>;
  storage: LogoutStorage;
  algorithms?: readonly ("RS256" | "ES256" | "EdDSA")[];
  requireSid?: boolean;
  policy?: Partial<AuthPolicy>;
  now?: () => number;
}

export interface ResourceAuthOptions {
  /** Explicit issuer/audience, trusted JWKS URL or confidential introspection configuration. */
  verification: Omit<VerifyAccessTokenRequestOptions, "dpop">;
  proof: ProofStorage;
  revocation: LogoutStorage;
  /** UserInfo/introspection supplied by the app. Reject inactive identity, throw unavailable on outages. */
  verifyActive(
    claims: JWTPayload,
    request: ResourceRequestInput,
  ): Promise<void>;
  onlineVerification: "always" | "sensitive";
  /** Defaults true. A provider without sid must use onlineVerification: always. */
  requireSid?: boolean;
  allowLoopbackHttp?: boolean;
  policy?: Partial<AuthPolicy>;
  now?: () => number;
}

/** Validated identity only, never an authorization/session/token cache. */
export interface IdentityCacheOptions<Value> {
  load(credential: string): Promise<Value>;
  /** Inject key derivation for non-token credentials; default is SHA-256. */
  key?(credential: string): Promise<string>;
  maxAgeMs?: number;
  capacity?: number;
  maxPending?: number;
  now?: () => number;
}
export interface IdentityCacheInput {
  fresh?: boolean;
  signal?: AbortSignal;
}
export interface OAuthIdentityValidatorOptions {
  providerId: string;
  /** App-owned additional-field projection. Never match identities by email. */
  subject(
    user: Parameters<
      NonNullable<NonNullable<BetterAuthOptions["user"]>["validateUserInfo"]>
    >[0]["user"],
  ): unknown;
  allowed?(profile: Record<string, unknown>): boolean | Promise<boolean>;
}
export interface AuthSessionBinding {
  id: string;
  userId: string;
  subject: string;
  sid?: string;
  expiresAt: number;
}
export interface SessionGrantGuardOptions {
  /** Authoritative native session read, not a cookie-cache-only result. */
  read(): Promise<AuthSessionBinding | null>;
  /** App verifies persistent revocation and current local permissions. */
  assertAllowed(binding: Readonly<AuthSessionBinding>): Promise<void>;
  now?: () => number;
}
export interface AuthRevocation {
  subject?: string;
  sid?: string;
  issuedAt: number;
  expiresAt: number;
}
export interface AuthRevocationIdentity {
  subject: string;
  sid?: string;
  issuedAt: number;
}

export type ServiceAccess = "read" | "write";

export interface AuthContext<Application extends string, User> {
  application: Application;
  clientId: string;
  scopes: string[];
  sessionId: string | null;
  user: User;
}

export interface Session<Auth = ApiAuthContext> {
  auth: Auth;
}

export interface SessionWithAppCredentials<
  Auth = ApiAuthContext,
> extends Session<Auth> {
  appCredentials?: { accessToken: string };
}

export interface ApiAuthContext {
  authenticated: true;
  verifiedBy: "better-auth" | "single-sign-on";
  user: {
    id: string;
    email: string;
    name: string | null;
    username: string | null;
    image: string | null;
    status: "active" | "inactive" | "suspended" | "deleted";
  };
  app: Record<string, unknown> | null;
  scopes: string[];
  sessionId: string | null;
  localRole: string | null;
}

export interface AppSessionCredentials<User> {
  id: string;
  subject: string;
  sid: string;
  createdAt: number;
  expiresAt: number;
  user: User;
  credentials: { accessToken: string };
}
