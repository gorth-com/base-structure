import { BetterFetchError, parseStandardSchema } from "@better-fetch/fetch";
import { createAuthRetry } from "@/modules/auth/client/retry";
import { CallerError, normalizeCallerError } from "@/modules/http/error";
import { createFetcher } from "@/modules/http/fetcher";
import { readResponseBody } from "@/utils/formatter";
import type {
  CallerMethodOptions,
  CallerOptions,
  CallerRequestOptions,
} from "@/utils/interface";
export function createCaller(options: CallerOptions = {}) {
  const fetcher = createFetcher(options.defaults);
  const retry = options.refresh
    ? createAuthRetry({
        refresh: options.refresh,
        getStatus: (error) =>
          error instanceof BetterFetchError ? error.status : undefined,
      })
    : undefined;

  function notify<Data>(
    kind: "success" | "error",
    setting: CallerRequestOptions<Data>["toast"],
    value: Data | CallerError,
  ) {
    if (setting === false || !options.notify) return;
    try {
      const configured = typeof setting === "object" ? setting[kind] : undefined;
      const message =
        typeof configured === "function"
          ? (configured as (value: Data | CallerError) => string)(value)
          : (configured ??
            (kind === "error" ? (value as CallerError).message : undefined));
      if (message) options.notify(kind, message);
    } catch {
      /* UI observers cannot change request outcome. */
    }
  }

  async function caller<
    Data = unknown,
    Body = unknown,
    Params = Record<string, unknown>,
  >(input: CallerRequestOptions<Data, Body, Params>): Promise<Data> {
    const {
      method = "GET",
      auth = true,
      unwrapData = true,
      schema,
      responseHandler,
      toast,
      onSuccess,
      onError,
      retryUnsafe,
      ...config
    } = input;
    const upperMethod = method.toUpperCase();
    const signal = config.signal ?? options.defaults?.signal ?? undefined;
    const request = async () => {
      const response = await fetcher({ ...config, method });
      if (!response.ok) {
        let payload: unknown;
        if (options.mapError)
          payload = await readResponseBody(response, "json").catch(() => undefined);
        else
          void response.body?.cancel().catch(() => {});
        throw new BetterFetchError(response.status, response.statusText, payload);
      }
      return response;
    };
    try {
      signal?.throwIfAborted();
      const response = retry
        ? await retry.withAuthRetry(request, {
            signal,
            enabled:
              auth &&
              (options.canRetry?.(config.url) ??
                !/(?:^|\/)auth(?:\/|\?|$)/.test(config.url)) &&
              (["GET", "HEAD", "OPTIONS"].includes(upperMethod) ||
                retryUnsafe === true),
          })
        : await request();
      let data =
        response.body === null || upperMethod === "HEAD"
          ? null
          : typeof responseHandler === "function"
            ? await responseHandler(response)
            : await readResponseBody(response, responseHandler ?? "content-type");
      if (
        typeof responseHandler !== "function" &&
        unwrapData &&
        data !== null &&
        typeof data === "object" &&
        "data" in data
      )
        data = data.data;
      const result = schema ? await parseStandardSchema(schema, data) : (data as Data);
      await onSuccess?.(result);
      notify("success", toast, result);
      return result;
    } catch (error) {
      let normalized = signal?.aborted && error === signal.reason
        ? new CallerError("Request cancelled", { code: "ERR_CANCELED" })
        : normalizeCallerError(error);
      if (options.mapError)
        normalized = options.mapError(
          normalized,
          error instanceof BetterFetchError ? error.error : undefined,
        );
      await onError?.(normalized);
      if (normalized.code !== "ERR_CANCELED")
        notify("error", toast, normalized);
      throw normalized;
    }
  }

  const http = {
    request: caller,
    get<Data = unknown, Params = Record<string, unknown>>(
      url: string,
      input: CallerMethodOptions<Data, never, Params> = {},
    ) {
      return caller<Data, never, Params>({ ...input, url, method: "GET" });
    },
    post<Data = unknown, Body = unknown, Params = Record<string, unknown>>(
      url: string,
      body?: Body,
      input: CallerMethodOptions<Data, Body, Params> = {},
    ) {
      return caller<Data, Body, Params>({
        ...input,
        url,
        method: "POST",
        body,
      });
    },
    put<Data = unknown, Body = unknown, Params = Record<string, unknown>>(
      url: string,
      body?: Body,
      input: CallerMethodOptions<Data, Body, Params> = {},
    ) {
      return caller<Data, Body, Params>({ ...input, url, method: "PUT", body });
    },
    patch<Data = unknown, Body = unknown, Params = Record<string, unknown>>(
      url: string,
      body?: Body,
      input: CallerMethodOptions<Data, Body, Params> = {},
    ) {
      return caller<Data, Body, Params>({
        ...input,
        url,
        method: "PATCH",
        body,
      });
    },
    delete<Data = unknown, Body = unknown, Params = Record<string, unknown>>(
      url: string,
      input: Omit<
        CallerRequestOptions<Data, Body, Params>,
        "url" | "method"
      > = {},
    ) {
      return caller<Data, Body, Params>({ ...input, url, method: "DELETE" });
    },
    head<Data = unknown, Params = Record<string, unknown>>(
      url: string,
      input: CallerMethodOptions<Data, never, Params> = {},
    ) {
      return caller<Data, never, Params>({ ...input, url, method: "HEAD" });
    },
    options<Data = unknown, Body = unknown, Params = Record<string, unknown>>(
      url: string,
      input: Omit<
        CallerRequestOptions<Data, Body, Params>,
        "url" | "method"
      > = {},
    ) {
      return caller<Data, Body, Params>({ ...input, url, method: "OPTIONS" });
    },
  };
  return {
    caller,
    http,
    reset: () => retry?.reset(),
    dispose: () => retry?.dispose(),
  };
}

export type {
  CallerOptions,
  CallerRequestOptions,
  CallerResponseHandler,
  CallerToastOptions,
} from "@/utils/interface";
