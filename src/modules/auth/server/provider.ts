import { AuthError } from "@/modules/auth/interface";
import { parseHttpEndpoint } from "@/utils/normalization";
import type { GenericOAuthConfig } from "better-auth/plugins/generic-oauth";

export interface OAuthProviderConfigOptions extends Omit<
  GenericOAuthConfig,
  "scopes" | "pkce" | "requireIdTokenVerification" | "responseType"
> {
  scopes: readonly string[];
  resources?: readonly string[];
  allowLoopbackHttp?: boolean;
}

/** Returns native options, not a plugin/auth instance. The app calls genericOAuth. */
export function createOAuthProviderConfig(
  options: OAuthProviderConfigOptions,
): GenericOAuthConfig {
  const { resources = [], scopes, allowLoopbackHttp, ...config } = options;
  try {
    if (
      !config.providerId ||
      !config.clientId ||
      !config.discoveryUrl ||
      scopes.some((scope) => !/^[\x21\x23-\x5B\x5D-\x7E]+$/.test(scope))
    )
      throw new Error();
    parseHttpEndpoint(config.discoveryUrl, { allowLoopbackHttp });
    for (const endpoint of [
      config.tokenUrl,
      config.userInfoUrl,
      config.endSessionEndpoint,
    ])
      if (endpoint) parseHttpEndpoint(endpoint, { allowLoopbackHttp });
    let authorizationUrl = config.authorizationUrl;
    if (authorizationUrl) {
      const url = parseHttpEndpoint(authorizationUrl, {
        allowLoopbackHttp,
        allowQuery: true,
      });
      const all = new Set([...url.searchParams.getAll("resource"), ...resources]);
      url.searchParams.delete("resource");
      for (const resource of all) {
        parseHttpEndpoint(resource, { allowLoopbackHttp });
        url.searchParams.append("resource", resource);
      }
      authorizationUrl = url.href;
    } else if (resources.length) throw new Error();
    return {
      ...config,
      authorizationUrl,
      scopes: [...new Set(scopes)],
      pkce: true,
      responseType: "code",
      requireIdTokenVerification: true,
    };
  } catch {
    throw new AuthError("invalid_configuration");
  }
}
