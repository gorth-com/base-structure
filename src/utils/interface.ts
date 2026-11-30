import type { CallerError } from "@/modules/http/error";
import type { CookieMethodsServer } from "@supabase/ssr";
import type {
  REALTIME_SUBSCRIBE_STATES,
  RealtimeChannel,
  RealtimeChannelOptions,
  SupabaseClient,
} from "@supabase/supabase-js";
import type {
  BetterFetchOption,
  ResponseType,
  StandardSchemaV1,
} from "@better-fetch/fetch";
import type {
  ResourceRequestInput,
  VerifyAccessTokenRequestOptions,
} from "better-auth/oauth2";
import type { JWTPayload, JWTVerifyGetKey } from "jose";
import type { BetterAuthOptions } from "better-auth";
import type { authUserStatuses } from "@/utils/formatter";

export interface AuthCookieInput {
  secure: boolean;
  maxAgeSeconds: number;
  path?: string;
}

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

export type CommonCookieMethods = Pick<
  CookieMethodsServer,
  "getAll" | "setAll"
>;

export type SupabaseAnyClient = SupabaseClient<any, any, any>;

export type RealtimeUtils = {
  createChannel: (
    topic: string,
    options?: RealtimeChannelOptions,
  ) => RealtimeChannel;
  subscribe: (
    channel: RealtimeChannel,
    callback?: (status: REALTIME_SUBSCRIBE_STATES, error?: Error) => void,
  ) => Promise<REALTIME_SUBSCRIBE_STATES>;
  removeChannel: (
    channel: RealtimeChannel,
  ) => Promise<"ok" | "timed out" | "error">;
  removeAllChannels: () => Promise<("ok" | "timed out" | "error")[]>;
};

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

export interface DesktopRpcRequest {
  url: string;
  method: "GET" | "POST";
  body?: string;
}

export interface DesktopRpcResponse {
  status: number;
  body: string;
}

export interface DesktopRpcPolicy {
  origin?: string;
  endpoint?: string;
  maxUrlLength?: number;
  maxBodyBytes?: number;
  maxResponseBytes?: number;
}

export interface DesktopRpcHandlerOptions extends DesktopRpcPolicy {
  handle(request: Request): Promise<Response>;
}

export interface DesktopRpcTransportOptions extends DesktopRpcPolicy {
  request(
    input: DesktopRpcRequest,
    signal?: AbortSignal,
  ): Promise<DesktopRpcResponse>;
}

export interface ShortcutDefinition {
  id: string;
  label: string;
  defaultAccelerator: string;
}

export interface Shortcut extends ShortcutDefinition {
  accelerator: string;
}

export interface ShortcutPolicy {
  isMac: boolean;
  /** Reserved bindings/actions belong to each app, not this package. */
  reserved: readonly string[];
}

export type CallerResponseType =
  ResponseType | "array-buffer" | "stream" | "content-type";

export type CallerResponseHandler<Data> =
  | CallerResponseType
  | ((response: Response) => Data | Promise<Data>);

export interface CallerToastOptions<Data> {
  success?: string | ((data: Data) => string);
  error?: string | ((error: CallerError) => string);
}

export interface CallerRequestOptions<
  Data = unknown,
  Body = unknown,
  Query = Record<string, unknown>,
> extends Omit<FetcherOptions<Body, Query>, "url" | "signal"> {
  url: string;
  signal?: AbortSignal;
  auth?: boolean;
  unwrapData?: boolean;
  schema?: StandardSchemaV1<unknown, Data>;
  responseHandler?: CallerResponseHandler<Data>;
  /** Mutations must explicitly opt into replay after a 401 (idempotent/auth-before-write). */
  retryUnsafe?: boolean;
  toast?: boolean | CallerToastOptions<Data>;
  onSuccess?(data: Data): void | Promise<void>;
  onError?(error: CallerError): void | Promise<void>;
}

export interface CallerOptions {
  defaults?: FetcherDefaults;
  refresh?(signal: AbortSignal): Promise<boolean>;
  /** App supplies UI notification implementation. No UI dependency in this module. */
  notify?(kind: "success" | "error", message: string): void;
  /** Explicit sanitizer for trusted endpoint errors. Receives the body only. */
  mapError?(error: CallerError, responseData: unknown): CallerError;
  canRetry?(url: string): boolean;
}

export type CallerMethodOptions<Data, Body, Params> = Omit<
  CallerRequestOptions<Data, Body, Params>,
  "url" | "method" | "body"
>;

export interface CallerErrorOptions {
  status?: number;
  code?: string;
  /** Opt-in safe endpoint metadata only. */
  details?: unknown;
}

export interface FetcherOptions<
  Body = unknown,
  Query = Record<string, unknown>,
> extends Omit<RequestInit, "body">,
    Pick<BetterFetchOption<Body>, "body" | "customFetchImpl" | "duplex" | "timeout"> {
  url: string | URL;
  baseURL?: string | null;
  query?: Query;
  maxResponseBytes?: number;
}

export type FetcherDefaults = Omit<FetcherOptions, "url" | "body" | "query">;

export interface WebResponseOptions {
  emptyBody?: boolean;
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

// Authentication and session contracts

export type ServiceAccess = "read" | "write";

export interface Binding<Variables extends object> {
  Variables: Variables;
}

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

export interface SsoAuthUser {
  id: string;
  email: string;
  name: string | null;
  username: string | null;
  image: string | null;
  status: AuthUserStatus;
}

export interface TimestampedUser {
  lastSeenAt?: Date | null;
  syncedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuthPageProps {
  searchParams: Promise<{
    redirect?: string | string[];
  }>;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  username: string | null;
  image: string | null;
}

export interface WebsiteAuthUser extends AuthUser {
  role?: string;
}

export interface AuthUserWithMetadata extends UserWithMetadata {
  name: string;
  email: string;
  image: string | null;
}

export interface AuthContextValue {
  account: AuthUser | null;
  loading: boolean;
  signingIn: boolean;
  error: Error | null;
  authenticated: boolean;
  refresh: () => Promise<AuthUser | null>;
  login: (returnTo?: string) => void;
  register: (returnTo?: string) => void;
  logout: (returnTo?: string) => Promise<void>;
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

export type CallerMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export type CallerToastConfig =
  | boolean
  | {
      loading?: string;
      success?: string;
      error?: string;
    };

export interface EndpointCallerOptions<TData = unknown> {
  url: string;
  method?: CallerMethod;
  data?: TData;
  params?: Record<string, unknown>;
  headers?: Record<string, string>;
  timeout?: number;
  toast?: CallerToastConfig;
  withCredentials?: boolean;
}

export interface CallerExtraOptions {
  auth?: boolean;
  baseURL?: string | null;
  unwrapData?: boolean;
}

export type CallerConfig<TData = unknown> = EndpointCallerOptions<TData> &
  CallerExtraOptions;

export type EndpointCallerRequestConfig<TData = unknown> =
  EndpointCallerRequestOptions<TData> & CallerExtraOptions;

export interface ApiErrorPayload {
  message?: unknown;
  error?: unknown;
  errors?: unknown;
}

export interface EndpointFetchArgs {
  url: string;
  baseUrl?: string | null;
  method?: CallerMethod;
  body?: unknown;
  data?: unknown;
  params?: Record<string, unknown>;
  headers?: HeadersInit;
  timeout?: number;
}

export interface EndpointFetchBaseQueryError {
  status: number | "FETCH_ERROR";
  data?: unknown;
  error?: string;
}

export interface EndpointQueryMeta {
  response?: { status: number };
}

export interface EndpointQueryReturnValue<TResult, TError> {
  data?: TResult;
  error?: TError;
  meta?: EndpointQueryMeta;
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

export interface EndpointApiResponseEnvelope<TData = unknown> {
  data?: TData;
  message?: string;
}

export interface ParamRequest {
  id: string;
}

export type EndpointCallerRequestOptions<TData = unknown> = Omit<
  EndpointCallerOptions<TData>,
  "method" | "url"
>;

export interface EndpointBaseQueryApi {
  signal?: AbortSignal;
}

export interface EndpointBaseQueryExtraOptions {
  endpointType?: "query" | "mutation";
}

export type EndpointBaseQueryFn<TArgs, TResult, TError> = (
  args: TArgs,
  api: EndpointBaseQueryApi,
  extraOptions?: EndpointBaseQueryExtraOptions,
) => Promise<EndpointQueryReturnValue<TResult, TError>>;

export type EndpointQueryArg<TArg> = {
  bivarianceHack: (arg: TArg) => string | EndpointFetchArgs;
}["bivarianceHack"];

export type EndpointQueryFn<TResult, TArg> = (
  arg: TArg,
  api: EndpointBaseQueryApi,
  extraOptions: EndpointBaseQueryExtraOptions | undefined,
  baseQuery: EndpointBaseQueryFn<
    string | EndpointFetchArgs,
    unknown,
    EndpointFetchBaseQueryError
  >,
) => Promise<EndpointQueryReturnValue<TResult, EndpointFetchBaseQueryError>>;

export interface EndpointDefinition<
  TResult = unknown,
  TArg = unknown,
  TType extends "query" | "mutation" = "query",
> {
  type: TType;
  query?: EndpointQueryArg<TArg>;
  queryFn?: EndpointQueryFn<TResult, TArg>;
  transformResponse?: (raw: unknown) => TResult;
  transformErrorResponse?: (raw: unknown) => unknown;
  providesTags?: unknown;
  invalidatesTags?: unknown;
}

export type EndpointFunctions<TEndpoints extends Record<string, unknown>> = {
  [K in keyof TEndpoints]: TEndpoints[K] extends EndpointDefinition<
    infer TResult,
    infer TArg,
    "query" | "mutation"
  >
    ? undefined extends TArg
      ? (
          arg?: TArg,
          api?: EndpointBaseQueryApi,
        ) => Promise<
          EndpointQueryReturnValue<TResult, EndpointFetchBaseQueryError>
        >
      : (
          arg: TArg,
          api?: EndpointBaseQueryApi,
        ) => Promise<
          EndpointQueryReturnValue<TResult, EndpointFetchBaseQueryError>
        >
    : never;
};

export interface EndpointHookOptions {
  skip?: boolean;
}

export interface EndpointHookResult<TResult, TArg> {
  data: TResult | null;
  error: EndpointFetchBaseQueryError | null;
  loading: boolean;
  result: EndpointQueryReturnValue<TResult, EndpointFetchBaseQueryError> | null;
  meta?: EndpointQueryMeta;
  refresh: (
    arg?: TArg,
  ) => Promise<EndpointQueryReturnValue<TResult, EndpointFetchBaseQueryError>>;
}

export type EndpointHookFunctions<TEndpoints extends Record<string, unknown>> =
  {
    [K in keyof TEndpoints]: TEndpoints[K] extends EndpointDefinition<
      infer TResult,
      infer TArg,
      "query" | "mutation"
    >
      ? undefined extends TArg
        ? (
            arg?: TArg,
            options?: EndpointHookOptions,
          ) => EndpointHookResult<TResult, TArg>
        : (
            arg: TArg,
            options?: EndpointHookOptions,
          ) => EndpointHookResult<TResult, TArg>
      : never;
  };

export interface EndpointBuilder {
  query<TResult, TArg>(
    definition: Omit<EndpointDefinition<TResult, TArg, "query">, "type">,
  ): EndpointDefinition<TResult, TArg, "query">;
  mutation<TResult, TArg>(
    definition: Omit<EndpointDefinition<TResult, TArg, "mutation">, "type">,
  ): EndpointDefinition<TResult, TArg, "mutation">;
}

export interface EndpointFetchBaseQueryConfig {
  baseUrl?: string;
  prepareHeaders?: (headers: Headers) => Promise<Headers> | Headers;
}

export interface QueryRequest {
  q: string;
}

// Desktop and download contracts

export type RpcRequest = DesktopRpcRequest;

export type RpcResponse = DesktopRpcResponse;

export interface FolderLocation {
  id: string;
  label: string;
  path: string;
  activePath: string;
  editable: boolean;
  description?: string;
}

export interface FolderSnapshot {
  folders: FolderLocation[];
  restartRequired: boolean;
}

export type UpdateStatus =
  | "disabled"
  | "idle"
  | "checking"
  | "current"
  | "available"
  | "downloading"
  | "downloaded"
  | "installing"
  | "error";

export interface UpdateState {
  version: string;
  status: UpdateStatus;
  availableVersion?: string;
  message: string;
}

export interface DesktopServerOptions {
  applicationDirectory: string;
  rendererDirectory?: string;
  development?: boolean;
  origin: string;
  capability: string;
  getIdentityId: () => string | null;
}

export interface UserProfileIdentity {
  id: string;
  name: string;
  username?: string;
  email?: string;
  image?: string;
  emailVerified?: boolean;
}

export interface UserProfileCache {
  ssoUserId: string;
  name: string;
  username: string | null;
  email: string | null;
  image: string | null;
  emailVerified: boolean | null;
  createdAt: number;
  syncedAt: number;
}

export interface DesktopRequestContext extends DesktopServerOptions {
  receiveAuthCallback: (url: string) => boolean;
  getUserProfile: (identityId: string) => UserProfileCache | null;
}

export interface DownloadOption {
  id: string;
  platform: "macos" | "windows" | "linux";
  architecture: "arm64" | "x64";
  label: string;
  description: string;
  url: string | null;
}

// UI and domain records

export interface CreateEndpointConfig<
  TEndpoints extends Record<string, unknown>,
> {
  baseQuery: EndpointBaseQueryFn<
    string | EndpointFetchArgs,
    unknown,
    EndpointFetchBaseQueryError
  >;
  reducerPath?: string;
  tagTypes?: string[];
  endpoints: (builder: EndpointBuilder) => TEndpoints;
}

export interface MembershipButtonProps {
  channelName?: string;
  className?: string;
}

export interface CommunityButtonProps {
  channelSlug: string;
  className?: string;
}

export type VideoLayout = "below" | "overlay" | "side";

export type VideoSize = "sm" | "md" | "lg" | "auto";

export type MetadataPosition = "below" | "left" | "right" | "top";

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

export type CategoryDataColumn = Record<string, unknown>;

export type IngredientDataColumn = Record<string, unknown>;

export type MenuDataColumn = Record<string, unknown>;

export type MenuItemDataColumn = Record<string, unknown>;

export type RecipeDataColumn = Record<string, unknown>;

export type ReservationDataColumn = Record<string, unknown>;

export type ReservationStatus = string;

export type TableDataColumn = Record<string, unknown>;

export type Cart = Record<string, unknown>;

export type CartItem = Record<string, unknown>;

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
    { title: "Waddles.com"; href: "waddles.com" },
    {
      title: "Subscribe here!";
      href: "youtube.com/@waddles?sub_confirmation=1";
    },
    { title: "Waddles Facebook"; href: "facebook.com/waddles" },
    { title: "Waddles Instagram"; href: "instagram.com/waddles" },
    { title: "Waddles TikTok"; href: "tiktok.com/@waddles" },
  ];
  url?: string;
  location?: string;
  joined?: Date;
  views?: number;
}

export interface FeedStatisticProps<Icon> {
  title?: string;
  description?: string | number;
  icon: Icon;
  color?:
    | "default"
    | "secondary"
    | "destructive"
    | "outline"
    | "danger"
    | "warning"
    | "info"
    | "success"
    | "primary-1"
    | "primary-2"
    | "primary-3"
    | "primary-4"
    | "primary-5";
}
