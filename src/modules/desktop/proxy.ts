import { z } from "zod";

export const proxySettingsSchema = z
  .object({
    mode: z.enum(["system", "direct", "http", "socks5"]),
    host: z.string().trim().max(253).default(""),
    port: z.number().int().min(1).max(65535).default(8080),
  })
  .superRefine((value, context) => {
    if (value.mode === "system" || value.mode === "direct") return;
    try {
      if (!value.host || /[\s/@?#;,\\]/.test(value.host)) throw new Error();
      const url = new URL("http://" + value.host + ":" + value.port);
      if (
        url.hostname.toLowerCase() !== value.host.toLowerCase() ||
        (url.port && Number(url.port) !== value.port)
      )
        throw new Error();
    } catch {
      context.addIssue({
        code: "custom",
        path: ["host"],
        message: "Enter a hostname or IP address without a scheme or path.",
      });
    }
  });
export type ProxySettings = z.infer<typeof proxySettingsSchema>;

export function electronProxyConfig(
  input: ProxySettings,
  proxyBypassRules = "localhost;127.0.0.1;[::1]",
) {
  const settings = proxySettingsSchema.parse(input);
  if (settings.mode === "system" || settings.mode === "direct")
    return { mode: settings.mode };
  return {
    mode: "fixed_servers" as const,
    proxyRules: `${settings.mode}://${settings.host}:${settings.port}`,
    proxyBypassRules,
  };
}
