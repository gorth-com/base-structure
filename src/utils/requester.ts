import { CallerError } from "@/utils/error";
import { readResponseBody } from "@/utils/formatter";
import type { FetcherDefaults, FetcherOptions, RequesterOptions } from "@/utils/interface";
import { transport } from "@/utils/transport";

export function createFetcher(defaults: FetcherDefaults = {}) {
  return function fetcher<Body, Query>(
    request: FetcherOptions<Body, Query>,
  ): Promise<Response> {
    const headers = new Headers(defaults.headers);
    new Headers(request.headers).forEach((value, name) => headers.set(name, value));
    return transport({ ...defaults, ...request, headers });
  };
}

export async function requester<Data = unknown, Body = unknown, Query = Record<string, unknown>>({
  responseType = "content-type",
  acceptStatus = (status) => status >= 200 && status < 300,
  ...options
}: RequesterOptions<Body, Query>) {
  const response = await transport(options);
  if (!acceptStatus(response.status)) {
    void response.body?.cancel().catch(() => {});
    throw new CallerError("Request failed", { status: response.status });
  }
  return {
    status: response.status,
    headers: response.headers,
    data: (await readResponseBody(response, responseType)) as Data,
  };
}

export type { FetcherDefaults, FetcherOptions, RequesterOptions } from "@/utils/interface";
