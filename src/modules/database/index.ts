export interface DatabasePoolOptions {
  connectionString: string;
  max: number;
  idleTimeoutMillis?: number;
  connectionTimeoutMillis?: number;
}

export interface DatabasePoolInput {
  connectionString: unknown;
  max?: unknown;
  defaultMax?: number;
  idleTimeoutMillis?: number;
  connectionTimeoutMillis?: number;
}

/** Parse app-supplied values; never read env or embed connection values in errors. */
export function parseDatabasePoolOptions(
  input: DatabasePoolInput,
): DatabasePoolOptions {
  try {
    if (typeof input.connectionString !== "string") throw new Error();
    const url = new URL(input.connectionString);
    if (
      !["postgres:", "postgresql:"].includes(url.protocol) ||
      !url.hostname ||
      url.hash
    )
      throw new Error();
    const raw = input.max ?? input.defaultMax ?? 5;
    const max =
      typeof raw === "string" && /^\d+$/.test(raw) ? Number(raw) : raw;
    if (typeof max !== "number" || !Number.isSafeInteger(max) || max < 1)
      throw new Error();
    for (const value of [
      input.idleTimeoutMillis,
      input.connectionTimeoutMillis,
    ])
      if (value !== undefined && (!Number.isSafeInteger(value) || value < 0))
        throw new Error();
    return {
      connectionString: input.connectionString,
      max,
      ...(input.idleTimeoutMillis === undefined
        ? {}
        : { idleTimeoutMillis: input.idleTimeoutMillis }),
      ...(input.connectionTimeoutMillis === undefined
        ? {}
        : { connectionTimeoutMillis: input.connectionTimeoutMillis }),
    };
  } catch {
    throw new TypeError("Invalid database pool configuration");
  }
}

/** App owns memoization, error listeners, connection lifetime and shutdown. */
export function createDatabasePoolFactory<Pool>(
  create: (options: DatabasePoolOptions) => Pool,
) {
  return (input: DatabasePoolInput): Pool =>
    create(parseDatabasePoolOptions(input));
}
