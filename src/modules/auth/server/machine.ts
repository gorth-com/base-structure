import { AuthError } from "@/modules/auth/interface";
import { parseHttpEndpoint } from "@/utils/normalization";
import { clientCredentialsTokenRequest, mergeScopes } from "better-auth/oauth2";
import { z } from "zod";

export const machineTokenSchema = z.object({
  access_token: z.string().min(1).max(32768),
  token_type: z.string().refine((value) => value.toLowerCase() === "bearer"),
  expires_in: z.number().int().positive(),
  scope: z.string().optional(),
});
export type MachineToken = z.infer<typeof machineTokenSchema>;

export interface MachineTokenRequestOptions {
  tokenEndpoint: string;
  clientId: string;
  clientSecret: string;
  method: "client_secret_basic" | "client_secret_post";
  scopes: readonly string[];
  resources: readonly string[];
  allowLoopbackHttp?: boolean;
}

/** Native SDK builds client authentication; no refresh, global secret/token cache or env access. */
export async function createMachineTokenRequest(options: MachineTokenRequestOptions) {
  try {
    parseHttpEndpoint(options.tokenEndpoint, {
      allowLoopbackHttp: options.allowLoopbackHttp,
    });
    if (
      !options.clientId ||
      !options.clientSecret ||
      !options.scopes.length ||
      !options.resources.length ||
      !["client_secret_basic", "client_secret_post"].includes(options.method) ||
      options.scopes.some((scope) => !/^[\x21\x23-\x5B\x5D-\x7E]+$/.test(scope))
    )
      throw new Error();
    for (const resource of options.resources)
      parseHttpEndpoint(resource, { allowLoopbackHttp: options.allowLoopbackHttp });
    const request = await clientCredentialsTokenRequest({
      options: { clientId: options.clientId, clientSecret: options.clientSecret },
      tokenEndpoint: options.tokenEndpoint,
      tokenEndpointAuth: { method: options.method },
      scope: mergeScopes(undefined, [...options.scopes]),
      resource: [...new Set(options.resources)],
    });
    return {
      url: options.tokenEndpoint,
      method: "POST" as const,
      headers: request.headers,
      body: request.body,
      redirect: "error" as const,
      cache: "no-store" as const,
    };
  } catch {
    throw new AuthError("invalid_configuration");
  }
}

export function parseMachineToken(value: unknown): MachineToken {
  const parsed = machineTokenSchema.safeParse(value);
  if (!parsed.success) throw new AuthError("rejected");
  return parsed.data;
}
