import { formatResponseHeaders } from "@/utils/formatter";
import type { WebResponseOptions } from "@/utils/interface";

/** Keep the upstream body and Set-Cookie values, dropping transport headers. */
export function toWebResponse(
  response: Response,
  options: WebResponseOptions = {},
): Response {
  if (options.emptyBody) void response.body?.cancel().catch(() => {});
  return new Response(options.emptyBody ? null : response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: formatResponseHeaders(response),
  });
}

export type { WebResponseOptions } from "@/utils/interface";
