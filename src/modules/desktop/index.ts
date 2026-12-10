export type {
  DesktopRpcPolicy,
  DesktopRpcRequest,
  DesktopRpcResponse,
  Shortcut,
  ShortcutDefinition,
  DesktopRpcHandlerOptions,
  DesktopRpcTransportOptions,
  RpcRequest,
  RpcResponse,
  FolderLocation,
  FolderSnapshot,
  UpdateStatus,
  UpdateState,
  DesktopServerOptions,
  UserProfileIdentity,
  UserProfileCache,
  DesktopRequestContext,
  DownloadOption,
} from "@/modules/desktop/interface";
export {
  createDesktopRpcHandler,
  createDesktopRpcTransport,
} from "@/modules/desktop/rpc";
export {
  createShortcutValidator,
  normalizeAccelerator,
  shortcutIdentity,
} from "@/modules/desktop/shortcut";
export type { ShortcutPolicy } from "@/modules/desktop/shortcut";
export {
  releaseVersion,
  isNewerRelease,
  parseRelease,
} from "@/modules/desktop/release";
export { proxySettingsSchema, electronProxyConfig } from "@/modules/desktop/proxy";
export type { ProxySettings } from "@/modules/desktop/proxy";
export { formatRpcFailure, resolveDesktopRpcPolicy } from "@/modules/desktop/rpc";
