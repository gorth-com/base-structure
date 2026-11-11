export interface HttpEndpointOptions {
  allowLoopbackHttp?: boolean;
  allowQuery?: boolean;
  originOnly?: boolean;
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

export function parseEpochMilliseconds(value: Date | string | number): number {
  const result =
    value instanceof Date
      ? value.getTime()
      : typeof value === "string"
        ? Date.parse(value)
        : value;
  if (!Number.isSafeInteger(result) || result < 0)
    throw new TypeError("Invalid timestamp");
  return result;
}
