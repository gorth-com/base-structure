import { ZodError } from "zod";

export interface ServiceFailure {
  status: number;
  code: string;
  headers?: HeadersInit;
  details?: Record<string, unknown>;
}

/** Only public codes belong here; never pass provider messages or credentials. */
export class ServiceError extends Error {
  constructor(
    public readonly code: string,
    public readonly status = 500,
  ) {
    if (
      !/^[a-z][a-z0-9_]{0,127}$/.test(code) ||
      !Number.isInteger(status) ||
      status < 400 ||
      status > 599
    )
      throw new TypeError("Invalid service error contract");
    super(code);
    this.name = "ServiceError";
  }
}

export function serviceFailure(error: unknown): ServiceFailure | undefined {
  if (error instanceof ServiceError) return { status: error.status, code: error.code };
  if (error instanceof ZodError)
    return {
      status: 400,
      code: "validation_error",
      details: {
        // Do not return custom messages, inputs or schema internals by default.
        issues: error.issues.map((issue) => ({ code: issue.code, path: issue.path })),
      },
    };
}
