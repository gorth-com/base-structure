import type { CallerErrorOptions } from "@/utils/interface";
import { BetterFetchError } from "@better-fetch/fetch";

export class CallerError extends Error {
  readonly status?: number;
  readonly code?: string;
  readonly details?: unknown;
  constructor(message: string, options: CallerErrorOptions = {}) {
    super(message);
    this.name = "CallerError";
    this.status = options.status;
    this.code = options.code;
    this.details = options.details;
  }
}

/** Only propagate the status from upstream failures by default. */
export function normalizeCallerError(error: unknown): CallerError {
  if (error instanceof CallerError) return error;
  if (error instanceof BetterFetchError)
    return new CallerError("Request failed", { status: error.status });
  if (error instanceof DOMException && error.name === "AbortError")
    return new CallerError("Request cancelled", { code: "ERR_CANCELED" });
  if (error instanceof DOMException && error.name === "TimeoutError")
    return new CallerError("Request timed out", { code: "ETIMEDOUT" });
  return new CallerError("Request failed");
}

export type { CallerErrorOptions } from "@/utils/interface";
