import { betterFetch } from "@better-fetch/fetch";
import {
  formatRequestUrl,
  limitResponseBytes,
  validateResponseByteLimit,
} from "@/utils/formatter";
import type { TransportOptions } from "@/utils/interface";

/** Preserve the upstream status, headers and unread body. */
export async function transport<Body, Query>({
  url,
  baseURL,
  query,
  maxResponseBytes,
  signal,
  timeout,
  ...options
}: TransportOptions<Body, Query>): Promise<Response> {
  validateResponseByteLimit(maxResponseBytes);
  const target = formatRequestUrl(url, baseURL, query);
  const deadline =
    timeout === undefined || timeout === 0
      ? undefined
      : AbortSignal.timeout(timeout);
  const requestSignal =
    deadline && signal
      ? AbortSignal.any([signal, deadline])
      : (deadline ?? signal);
  requestSignal?.throwIfAborted();

  const headers = new Headers(options.headers);
  let body: unknown = options.body;
  if (typeof body === "number" || typeof body === "boolean") {
    if (!headers.has("Content-Type"))
      headers.set("Content-Type", "application/json");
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
      requestSignal?.throwIfAborted();
      // Keep the encoded URL, including signed query strings.
      context.url = target;
    },
    onResponse({ response }) {
      upstream = response;
      // Better Fetch parses its hook result. Leave the upstream body unread.
      return new Response(null, { status: 204 });
    },
  });
  if (!upstream) throw new Error("Better Fetch did not produce a response");
  return limitResponseBytes(upstream, maxResponseBytes);
}
