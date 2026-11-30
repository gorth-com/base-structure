import { betterFetch } from "@better-fetch/fetch";
import { formatRequestUrl, limitResponseBytes } from "@/utils/formatter";
import type { FetcherDefaults, FetcherOptions } from "@/utils/interface";

/** Preserve the upstream status, headers and unread body. */
export async function callResponse<Body, Query>({
  url,
  baseURL,
  query,
  maxResponseBytes,
  signal,
  timeout,
  ...options
}: FetcherOptions<Body, Query>): Promise<Response> {
  if (
    maxResponseBytes !== undefined &&
    (!Number.isSafeInteger(maxResponseBytes) || maxResponseBytes < 0)
  )
    throw new RangeError("maxResponseBytes must be a non-negative safe integer");
  const target = formatRequestUrl(url, baseURL, query);
  const deadline = timeout ? AbortSignal.timeout(timeout) : undefined;
  const requestSignal =
    deadline && signal ? AbortSignal.any([deadline, signal]) : (deadline ?? signal);
  requestSignal?.throwIfAborted();

  const headers = new Headers(options.headers);
  let body: unknown = options.body;
  if (typeof body === "number" || typeof body === "boolean") {
    if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    body = JSON.stringify(body);
  }

  let upstream: Response | undefined;
  await betterFetch(target.href, {
    ...options,
    body,
    headers,
    signal: requestSignal,
    ...(body instanceof ReadableStream ? { duplex: "half" } : {}),
    onRequest(context) {
      // The URL is already resolved and encoded, including signed query strings.
      context.url = target;
    },
    onResponse({ response }) {
      upstream = response;
      // Better Fetch parses its hook result. Leave the upstream body unread.
      return new Response(null, { status: 204 });
    },
  });
  if (!upstream) throw new Error("Better Fetch did not produce a response");
  return maxResponseBytes === undefined
    ? upstream
    : limitResponseBytes(upstream, maxResponseBytes);
}

export function createFetcher(defaults: FetcherDefaults = {}) {
  return function fetcher<Body, Query>(
    request: FetcherOptions<Body, Query>,
  ): Promise<Response> {
    const headers = new Headers(defaults.headers);
    new Headers(request.headers).forEach((value, name) => headers.set(name, value));
    return callResponse({ ...defaults, ...request, headers });
  };
}

export type { FetcherDefaults, FetcherOptions } from "@/utils/interface";
