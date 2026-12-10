import type {
  AuthIdentity,
  OAuthIdentityClaims,
  ApiErrorPayload,
  AuthUser,
  AuthUserStatus,
  HttpEndpointOptions,
  ResponseType,
  ServiceProfileFields,
  SsoAuthUser,
  SsoAuthUserClaims,
  SsoExchangeResponse,
  TimestampedUser,
} from "@/utils/interface";
import { detectResponseType, jsonParse } from "@better-fetch/fetch";
import { resolveReturnPath } from "@/modules/auth/policy";
import { absoluteUrlSchema, httpUrlSchema } from "@/utils/schema";

/** Call only after provider identity validation. Never project authorization roles. */
export function formatOAuthIdentity(data: OAuthIdentityClaims): AuthIdentity {
  return {
    subject: data.sub,
    name: data.name,
    email: data.email,
    emailVerified: data.email_verified,
    username: data.preferred_username,
    image: data.picture,
  };
}

/** Syntax/transport validation only; callers still own destination allowlists. */
export function parseHttpEndpoint(
  value: string,
  options: HttpEndpointOptions = {},
): URL {
  try {
    if (typeof value !== "string" || value !== value.trim()) throw new Error();
    const url = new URL(value);
    if (
      url.username ||
      url.password ||
      url.hash ||
      (!options.allowQuery && url.search) ||
      (options.originOnly && url.pathname !== "/") ||
      (url.protocol !== "https:" &&
        !(
          options.allowLoopbackHttp &&
          url.protocol === "http:" &&
          ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
        ))
    )
      throw new Error();
    return url;
  } catch {
    throw new TypeError("Invalid HTTP endpoint");
  }
}

export function parseByteCount(value: unknown): number {
  const number =
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  if (typeof number !== "number" || !Number.isSafeInteger(number) || number < 0)
    throw new TypeError("Invalid byte count");
  return number;
}

export function formatResponseHeaders(response: Response) {
  const headers = new Headers(response.headers);
  for (const name of (headers.get("connection") ?? "").split(",")) {
    if (name.trim()) headers.delete(name.trim());
  }
  // Fetch exposes a decoded body. The original wire headers can describe compressed bytes.
  for (const name of [
    "content-length",
    "content-encoding",
    "transfer-encoding",
    "connection",
    "keep-alive",
    "trailer",
    "upgrade",
    "proxy-authenticate",
    "proxy-authorization",
  ])
    headers.delete(name);
  return headers;
}

export function formatResponseBody(
  data: unknown,
  headers: Headers,
): BodyInit | null {
  if (data === undefined) return null;
  if (
    typeof data === "string" ||
    data instanceof Blob ||
    data instanceof ReadableStream
  )
    return data;
  if (data instanceof ArrayBuffer) return data;
  if (ArrayBuffer.isView(data)) {
    const bytes = new Uint8Array(data.byteLength);
    bytes.set(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
    return bytes;
  }
  if (data instanceof URLSearchParams || data instanceof FormData) return data;
  if (typeof data === "object" && data !== null && "pipe" in data)
    throw new TypeError("Supply mapBody for a Node stream");
  if (!headers.has("content-type"))
    headers.set("content-type", "application/json");
  return JSON.stringify(data);
}

// URL and request policies

function appendQuery(search: URLSearchParams, key: string, value: unknown) {
  if (value == null) return;
  if (value instanceof Date) search.append(key, value.toISOString());
  else if (Array.isArray(value)) {
    value.forEach((entry, index) => {
      const suffix = entry !== null && typeof entry === "object" ? index : "";
      appendQuery(search, `${key}[${suffix}]`, entry);
    });
  } else if (typeof value === "object") {
    for (const [child, entry] of Object.entries(value))
      appendQuery(search, `${key}[${child}]`, entry);
  } else search.append(key, String(value));
}

export function formatRequestUrl(
  url: string | URL,
  baseURL?: string | null,
  query?: unknown,
): URL {
  const location = globalThis.location?.href;
  const value = String(url);
  const base = baseURL
    ? httpUrlSchema.parse(new URL(baseURL, location))
    : location;
  let path = value;
  if (
    base instanceof URL &&
    !absoluteUrlSchema.safeParse(value).success &&
    !value.startsWith("//")
  ) {
    if (!base.pathname.endsWith("/")) base.pathname += "/";
    base.search = "";
    base.hash = "";
    if (path.startsWith("/")) path = path.slice(1);
  }

  const target = httpUrlSchema.parse(new URL(path, base));
  for (const [key, entry] of Object.entries(query ?? {}))
    appendQuery(target.searchParams, key, entry);
  return target;
}

export async function readResponseBody(
  response: Response,
  type: ResponseType,
): Promise<unknown> {
  if (!response.body) return null;
  if (type === "content-type") type = detectResponseType(response);
  if (type === "stream") return response.body;
  if (type === "array-buffer") return response.arrayBuffer();
  if (type === "blob") return response.blob();
  const text = await response.text();
  return type === "json" ? (jsonParse(text) as unknown) : text;
}

export function validateResponseByteLimit(maxResponseBytes?: number): void {
  if (
    maxResponseBytes !== undefined &&
    (!Number.isSafeInteger(maxResponseBytes) || maxResponseBytes < 0)
  )
    throw new RangeError("maxResponseBytes must be a non-negative safe integer");
}

export function limitResponseBytes(
  response: Response,
  maxResponseBytes?: number,
): Response {
  validateResponseByteLimit(maxResponseBytes);
  if (maxResponseBytes === undefined || !response.body) return response;

  let bytes = 0;
  const body = response.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        bytes += chunk.byteLength;
        if (bytes > maxResponseBytes)
          throw new RangeError("Response exceeds maxResponseBytes");
        controller.enqueue(chunk);
      },
    }),
  );
  return new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}

export function unwrapResponseData<T = unknown>(
  payload: unknown,
  unwrap: boolean,
): T {
  if (unwrap && payload !== null && typeof payload === "object" && "data" in payload) {
    return (payload as { data: T }).data;
  }
  return payload as T;
}

export function resolveInternalPath(value: unknown, fallback = "/") {
  if (typeof value !== "string") return fallback;
  try {
    return resolveReturnPath(value);
  } catch {
    return fallback;
  }
}

export function resolveAccountReturnPath(
  value: unknown,
  fallback = "/account",
) {
  const path = resolveInternalPath(value, fallback);
  return path.startsWith("/auth/") ? fallback : path;
}

export function isRouteMatch(pathname: string, route: string) {
  return pathname === route || pathname.startsWith(`${route}/`);
}

export function isPublicRoute(
  pathname: string,
  publicPrefixes: readonly string[],
) {
  return (
    pathname === "/" ||
    publicPrefixes.some((prefix) => isRouteMatch(pathname, prefix))
  );
}

export function readRouteId(value: string | string[] | undefined) {
  const id = Array.isArray(value) ? value[0] : value;

  return id ? decodeURIComponent(id) : "";
}

export function isInternalRoute(url: string, includeDemo = false) {
  return url.startsWith("/auth/") || (includeDemo && url.startsWith("/demo/"));
}

export function normalizeOrigin(value: string) {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

export function isAbsoluteHttpUrl(value: string | null) {
  if (!value) {
    return false;
  }

  try {
    const target = new URL(value);
    return ["http:", "https:"].includes(target.protocol);
  } catch {
    return false;
  }
}

export function formatApiPath(
  path: string,
  internalApiDomains: ReadonlySet<string>,
  externalApiDomains: ReadonlySet<string>,
) {
  const domain = /^\/([a-z-]+)(?:[/?#]|$)/.exec(path)?.[1];
  if (!domain) return path;
  if (internalApiDomains.has(domain)) return "/internal" + path;
  if (externalApiDomains.has(domain)) return "/external" + path;
  return path;
}

export const resolveRedirect = (
  value: string | null,
  clientOrigin: string | null | undefined,
) => {
  if (!value) {
    return null;
  }

  try {
    const target = new URL(value);
    if (!["http:", "https:"].includes(target.protocol)) {
      return null;
    }

    if (!clientOrigin || target.origin !== clientOrigin) {
      return null;
    }

    return target.toString();
  } catch {
    return null;
  }
};

export function getCorsHeaders(
  request: Request,
  clientOrigin: string | null | undefined,
): HeadersInit {
  const origin = request.headers.get("origin");

  if (!origin || !clientOrigin || normalizeOrigin(origin) !== clientOrigin) {
    return {};
  }

  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    Vary: "Origin",
  };
}

// Request and response formatting

export function getRecordString(
  record: Record<string, unknown> | undefined,
  key: string,
) {
  const value = record?.[key];
  return typeof value === "string" ? value : null;
}

export function getErrorStatus(error: unknown) {
  return error instanceof Error &&
    "status" in error &&
    typeof error.status === "number"
    ? error.status
    : null;
}

export function getPayloadValue(
  payload: FormData | Record<string, unknown>,
  key: string,
) {
  const value = payload instanceof FormData ? payload.get(key) : payload[key];
  return typeof value === "string" ? value.trim() : "";
}

export function getSafeHeaders(
  headers: Headers,
  hiddenHeaders: readonly string[] = ["authorization", "cookie"],
) {
  const hidden = new Set(hiddenHeaders.map((header) => header.toLowerCase()));

  return Object.fromEntries(
    Array.from(headers.entries()).filter(
      ([key]) => !hidden.has(key.toLowerCase()),
    ),
  );
}

export function parseBoolean(value: string | undefined, fallback: boolean) {
  return value === undefined ? fallback : value === "true";
}

export function getStringSeed(value: string) {
  return Array.from(value).reduce(
    (seed, character) => (seed * 31 + character.charCodeAt(0)) >>> 0,
    17,
  );
}

export function stringifyJson(value: unknown) {
  return JSON.stringify(value, null, 2);
}

export function normalizeRequestRecord(
  record: Record<string, unknown> | undefined,
  mode: "headers",
): Record<string, string> | undefined;

export function normalizeRequestRecord(
  record: Record<string, unknown> | undefined,
  mode: "params",
): Record<string, string | number | boolean | null | undefined> | undefined;

export function normalizeRequestRecord(
  record: Record<string, unknown> | undefined,
  mode: "headers" | "params",
) {
  if (!record) return undefined;

  return Object.entries(record).reduce<
    Record<string, string | number | boolean | null | undefined>
  >((result, [key, value]) => {
    if (mode === "headers") {
      if (value !== undefined && value !== null) result[key] = String(value);
    } else if (typeof value === "object" && value !== null) {
      result[key] = JSON.stringify(value);
    } else if (
      value === undefined ||
      value === null ||
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean"
    ) {
      result[key] = value;
    }

    return result;
  }, {});
}

export function parseJsonInput(
  value: string,
  options: {
    label: string;
    objectOnly: true;
    onError: (description: string) => void;
  },
): Record<string, unknown> | null | undefined;

export function parseJsonInput(
  value: string,
  options: {
    label: string;
    objectOnly?: false;
    onError: (description: string) => void;
  },
): unknown | null | undefined;

export function parseJsonInput(
  value: string,
  {
    label,
    objectOnly = false,
    onError,
  }: {
    label: string;
    objectOnly?: boolean;
    onError: (description: string) => void;
  },
) {
  const text = value.trim();
  if (!text) return undefined;

  try {
    const parsed = JSON.parse(text);
    if (
      objectOnly &&
      (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
    ) {
      onError(label + " must be a valid JSON object");
      return null;
    }
    return parsed;
  } catch {
    onError(label + " is not valid JSON");
    return null;
  }
}

export function getPayloadMessage(payload: unknown, includeEmpty = true) {
  if (typeof payload === "string") return payload || (includeEmpty ? "" : null);
  if (!payload || typeof payload !== "object") return null;
  const data = payload as ApiErrorPayload;
  if (Array.isArray(data.errors)) {
    const messages = data.errors.flatMap((item) => {
      if (!item || typeof item !== "object" || !("message" in item)) return [];
      return typeof item.message === "string" && (includeEmpty || item.message)
        ? [item.message]
        : [];
    });
    if (messages.length) return messages.join(", ");
  }
  if (typeof data.message === "string") return data.message;
  return typeof data.error === "string" ? data.error : null;
}

export function getStatusMessage(status: number | undefined) {
  if (status === 401) return "Your session has expired";
  if (status === 403)
    return "You do not have permission to perform this action";
  if (status === 404) return "Data not found";
  if (status === 500) return "Internal server error";
  return status ? "Error " + status : "Request failed";
}

// Identity and session projections

export function getAuthUserStatus(value: unknown): AuthUserStatus {
  return authUserStatuses.includes(value as AuthUserStatus)
    ? (value as AuthUserStatus)
    : "active";
}

export function formatSsoAuthUser(
  payload: SsoAuthUserClaims,
): SsoAuthUser | null {
  if (!payload.sub || !payload.email) return null;

  return {
    id: payload.sub,
    email: payload.email,
    name: payload.name ?? getRecordString(payload.user_metadata, "name"),
    username:
      payload.preferred_username ??
      getRecordString(payload.user_metadata, "username"),
    image:
      payload.picture ??
      getRecordString(payload.user_metadata, "avatar_url") ??
      getRecordString(payload.user_metadata, "picture"),
    status: getAuthUserStatus(payload.status),
  };
}

export function getAppClaim(payload: SsoAuthUserClaims, claimName: string) {
  const claim = payload[claimName];

  if (claim && typeof claim === "object") {
    return claim as Record<string, unknown>;
  }

  return payload.gorth_app ?? null;
}

export function formatUser<T extends TimestampedUser>(user: T) {
  return {
    ...user,
    lastSeenAt: user.lastSeenAt?.toISOString() ?? null,
    syncedAt: user.syncedAt.toISOString(),
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

export function formatPublicSession(record: {
  subject: string;
  expiresAt: number;
  user: {
    name: string;
    email: string;
    username: string | null;
    image: string | null;
  };
}) {
  const { name, email, username, image } = record.user;
  return {
    user: { id: record.subject, name, email, username, image },
    expiresAt: record.expiresAt,
  };
}

export function buildEndSessionUrl({
  issuer,
  idToken,
  clientId,
  postLogoutRedirectUri,
}: {
  issuer: string;
  idToken?: string;
  clientId: string;
  postLogoutRedirectUri: string;
}) {
  if (!idToken) return null;

  const url = new URL("/auth/oauth2/end-session", issuer);
  url.searchParams.set("id_token_hint", idToken);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("post_logout_redirect_uri", postLogoutRedirectUri);
  return url.toString();
}

export function formatAuthUser(user: {
  externalUserId: string;
  name: string;
  email: string;
  username?: string | null;
  image?: string | null;
}): AuthUser {
  return {
    id: user.externalUserId,
    name: user.name,
    email: user.email,
    username: user.username ?? null,
    image: user.image ?? null,
  };
}

export function formatLocalUser<
  T extends TimestampedUser & {
    id: string;
    externalUserId: string;
    name: string;
    username: string | null;
    role: string;
    status: AuthUserStatus;
    email: string;
    image: string | null;
    metadata: unknown;
  },
>(user: T) {
  return {
    id: user.id,
    externalUserId: user.externalUserId,
    name: user.name,
    username: user.username,
    role: user.role,
    status: user.status,
    email: user.email,
    image: user.image,
    metadata: user.metadata,
    lastSeenAt: user.lastSeenAt?.toISOString() ?? null,
    syncedAt: user.syncedAt.toISOString(),
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

export const authUserStatuses = [
  "active",
  "inactive",
  "suspended",
  "deleted",
] as const;

export function formatServiceProfile(profile: ServiceProfileFields) {
  const username = profile.preferred_username?.trim().toLowerCase();
  return {
    externalUserId: profile.sub,
    email: profile.email,
    name: profile.name?.trim() ?? "",
    username: username && /^[a-z0-9._]{5,32}$/.test(username) ? username : null,
    image: profile.picture ?? null,

    lastSeenAt: new Date(),
  };
}

export function formatServiceProfileWithRole(
  profile: ServiceProfileFields & { role?: string | null },
) {
  return {
    ...formatServiceProfile(profile),
    role: profile.role?.trim().toLowerCase() || "user",
  };
}

export function getStringClaim(value: unknown) {
  return typeof value === "string" && value ? value : null;
}

export function getAudienceClaim(value: unknown) {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    return (
      value.find(
        (audience): audience is string => typeof audience === "string",
      ) ?? null
    );
  }

  return null;
}

export function getSsoUser(payload: unknown): AuthUser | null {
  const data = payload as SsoExchangeResponse;

  if (
    !data.user ||
    typeof data.user.id !== "string" ||
    typeof data.user.email !== "string"
  ) {
    return null;
  }

  return data.user;
}
