// import type { CookieMethodsServer } from "@supabase/ssr";
// import type {
//   REALTIME_SUBSCRIBE_STATES,
//   RealtimeChannel,
//   RealtimeChannelOptions,
//   SupabaseClient,
// } from "@supabase/supabase-js";
import type {
  BetterFetchOption,
  ResponseType as BetterFetchResponseType,
} from "@better-fetch/fetch";
import type { authUserStatuses } from "@/utils/formatter";

export interface OAuthIdentityClaims {
  sub: string;
  name?: string;
  email?: string;
  email_verified?: boolean;
  preferred_username?: string | null;
  picture?: string | null;
}

export type DatabaseSchema<T> = string & keyof Omit<T, "__InternalSupabase">;
export type DefaultSchema<T> =
  "public" extends DatabaseSchema<T> ? "public" : DatabaseSchema<T>;

export interface AuthRetryOptions {
  /** App session read/refresh or trusted IPC; never return OAuth tokens. */
  refresh(signal: AbortSignal): Promise<boolean>;
  getStatus(error: unknown): number | undefined;
}

export interface AuthRetryInput {
  enabled?: boolean;
  signal?: AbortSignal;
}

/** Public identity projection; provider roles never overwrite local roles. */
export interface AuthIdentity {
  subject: string;
  name?: string;
  email?: string;
  emailVerified?: boolean;
  username?: string | null;
  image?: string | null;
}

export interface AuthPolicy {
  sessionMaxAgeMs: number;
  transactionMaxAgeMs: number;
  identityMaxAgeMs: number;
  refreshLeewayMs: number;
  clockToleranceSeconds: number;
  logoutMaxAgeSeconds: number;
  /** Cover the longest accepted access/app-session lifetime, not logout JWT expiry. */
  revocationRetentionMs: number;
}

export type AuthErrorCode =
  | "invalid_configuration"
  | "rejected"
  | "forbidden"
  | "unavailable"
  | "cancelled";

export interface AuthFreshnessInput {
  verifiedAt: number;
  accessExpiresAt: number;
  fresh?: boolean;
}

export interface AuthFreshness {
  expired: boolean;
  refresh: boolean;
  verifyIdentity: boolean;
}

// export type CommonCookieMethods = Pick<
//   CookieMethodsServer,
//   "getAll" | "setAll"
// >;

// export type SupabaseAnyClient = SupabaseClient<any, any, any>;

// export type RealtimeUtils = {
//   createChannel: (
//     topic: string,
//     options?: RealtimeChannelOptions,
//   ) => RealtimeChannel;
//   subscribe: (
//     channel: RealtimeChannel,
//     callback?: (status: REALTIME_SUBSCRIBE_STATES, error?: Error) => void,
//   ) => Promise<REALTIME_SUBSCRIBE_STATES>;
//   removeChannel: (
//     channel: RealtimeChannel,
//   ) => Promise<"ok" | "timed out" | "error">;
//   removeAllChannels: () => Promise<("ok" | "timed out" | "error")[]>;
// };

export type UploadInput = {
  bucket: string;
  path: string;
  fileBody: File | Blob | ArrayBuffer | ArrayBufferView | string;
  options?: Record<string, unknown>;
};

export type UploadUtils = {
  upload: (input: UploadInput) => Promise<any>;
  upsert: (input: UploadInput) => Promise<any>;
  remove: (bucket: string, paths: string[]) => Promise<any>;
  getPublicUrl: (
    bucket: string,
    path: string,
  ) => { data: { publicUrl: string } };
  createSignedUrl: (
    bucket: string,
    path: string,
    expiresIn: number,
  ) => Promise<any>;
};

export interface CallerErrorOptions {
  status?: number;
  code?: string;
  /** Opt-in safe endpoint metadata only. */
  details?: unknown;
}

export type ResponseType =
  BetterFetchResponseType | "array-buffer" | "stream" | "content-type";

/** @deprecated Use ResponseType. */
export type CallerResponseType = ResponseType;

export interface TransportOptions<Body = unknown, Query = Record<string, unknown>>
  extends
    Omit<RequestInit, "body">,
    Pick<
      BetterFetchOption<Body>,
      "body" | "customFetchImpl" | "duplex" | "timeout"
    > {
  url: string | URL;
  baseURL?: string | null;
  query?: Query;
  maxResponseBytes?: number;
  next?: { revalidate?: number | false; tags?: string[] };
  priority?: "high" | "low" | "auto";
}

/** Options for the public HTTP fetcher. */
export interface FetcherOptions<Body = unknown, Query = Record<string, unknown>>
  extends TransportOptions<Body, Query> {}

export type FetcherDefaults = Omit<FetcherOptions, "url" | "body" | "query">;

export interface HttpEndpointOptions {
  allowLoopbackHttp?: boolean;
  allowQuery?: boolean;
  originOnly?: boolean;
}

export interface RequesterOptions<
  Body = unknown,
  Query = Record<string, unknown>,
> extends FetcherOptions<Body, Query> {
  responseType?: ResponseType;
  acceptStatus?: (status: number) => boolean;
}

export interface WebResponseOptions {
  emptyBody?: boolean;
}

// Authentication and session contracts

export type AuthUserStatus = (typeof authUserStatuses)[number];

export interface SsoAuthUserClaims extends Record<string, unknown> {
  sub?: string;
  email?: string;
  name?: string | null;
  preferred_username?: string | null;
  status?: AuthUserStatus;
  picture?: string | null;
  user_metadata?: Record<string, unknown>;
  gorth_app?: Record<string, unknown>;
}

export interface TimestampedUser {
  lastSeenAt?: Date | null;
  syncedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuthUser {
  id: string;
  email: string;
  // name: string;
  name: string | null;
  username: string | null;
  image: string | null;
}

export interface SsoAuthUser extends AuthUser {
  status: AuthUserStatus;
}

export interface WebsiteAuthUser extends AuthUser {
  role?: string;
}

export interface AuthUserWithMetadata extends UserWithMetadata {
  name: string;
  email: string;
  image: string | null;
}

export interface AuthMeResponse<User = AuthUser> {
  user?: User | null;
  gorth_app?: Record<string, unknown>;
  logout_url?: string | null;
  error?: string;
}

export interface WebsiteAuthMeResponse {
  user: WebsiteAuthUser | null;
}

export interface AuthUserResponse {
  user?: AuthUser | null;
  sso_sub?: string;
  email?: string;
}

export interface SsoAppContext {
  id: string;
  origin: string;
  redirect_uri: string;
  next?: string | null;
  issued_at?: number;
}

export interface SsoExchangeResponse extends AuthUserResponse {
  access_token?: string;
  refresh_token?: string;
  id_token?: string;
  expires_in?: number;
  expires_at?: number;
  refresh_token_expires_in?: number;
  scope?: string;
  gorth_app?: SsoAppContext & Record<string, unknown>;
  error?: string;
}

export interface User {
  name: string;
  email: string;
  avatar: string;
  username: string | null;
}

export interface UserWithMetadata {
  id: string;
  username: string | null;
  email?: string;
  app_metadata?: Record<string, unknown>;
  user_metadata?: Record<string, unknown>;
}

export interface ServiceProfileFields {
  sub: string;
  email: string;
  name?: string | null;
  preferred_username?: string | null;
  picture?: string | null;
}

// HTTP and endpoint contracts

export interface ExternalOriginInput {
  url: string;
  enabled: boolean;
}

export interface ExternalOrigin extends ExternalOriginInput {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export interface ApiErrorPayload {
  message?: unknown;
  error?: unknown;
  errors?: unknown;
}

export interface DemoApiRequest {
  params?: Record<string, string | number | boolean | null | undefined>;
  body?: unknown;
  data?: unknown;
  headers?: Record<string, string>;
  timeout?: number;
}

export interface DemoApiData {
  id: string;
  source: string;
  route: string;
  url: string;
  method: string;
  status: "ok";
  generatedAt: string;
  params: Record<string, string>;
  body: unknown;
  headers: Record<string, string>;
  cookieNames: string[];
  hasAuthorization: boolean;
}

export interface DemoApiError {
  status: number | "FETCH_ERROR";
  error?: string;
  data?: unknown;
}

export interface DemoApiResult {
  data?: DemoApiData;
  error?: DemoApiError;
}

export interface ParamRequest {
  id: string;
}

export interface QueryRequest {
  q: string;
}

// Domain records

export interface SuggestionItem {
  video: {
    id: string;
    thumbnail: string;
    title: string;
    publishedAt: string;
    duration: string;
  };
  channel: {
    name: string;
    slug: string;
    avatar: string;
  };
}

/** @deprecated Use the category projection from the owning catalog. */
export type CategoryDataColumn = Record<string, unknown>;

/** @deprecated Use the ingredient projection from Restaurant. */
export type IngredientDataColumn = Record<string, unknown>;

/** @deprecated Use the menu projection from Restaurant. */
export type MenuDataColumn = Record<string, unknown>;

/** @deprecated Use the menu item projection from Restaurant. */
export type MenuItemDataColumn = Record<string, unknown>;

/** @deprecated Use the recipe projection from Restaurant. */
export type RecipeDataColumn = Record<string, unknown>;

/** @deprecated Use the reservation projection from the owning booking domain. */
export type ReservationDataColumn = Record<string, unknown>;

/** @deprecated Use the reservation status defined by the owning booking domain. */
export type ReservationStatus = string;

/** @deprecated Use the dining table projection from Restaurant. */
export type TableDataColumn = Record<string, unknown>;

/** @deprecated Use the cart contract from Commerce or the consuming app. */
export type Cart = Record<string, unknown>;

/** @deprecated Use the cart item contract from Commerce or the consuming app. */
export type CartItem = Record<string, unknown>;

/** @deprecated Use the cart with items projection from Commerce or the consuming app. */
export type CartWithItems = Cart & { items?: CartItem[] };

export interface Channel {
  id?: string;
  name?: string;
  handle?: string;
  avatar?: string;
  subscribers?: number;
  videos?: number;
  description?: string;
  links?: [
    { title: "Gorth"; href: "gorth.com" },
    {
      title: "Subscribe here!";
      href: "youtube.com";
    },
    { title: "Facebook"; href: "facebook.com" },
    { title: "Instagram"; href: "instagram.com" },
    { title: "TikTok"; href: "tiktok.com" },
  ];
  url?: string;
  location?: string;
  joined?: Date;
  views?: number;
}
