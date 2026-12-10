export interface DesktopRpcRequest {
  url: string;
  method: "GET" | "POST";
  body?: string;
}

export interface DesktopRpcResponse {
  status: number;
  body: string;
}

export interface DesktopRpcPolicy {
  origin?: string;
  endpoint?: string;
  maxUrlLength?: number;
  maxBodyBytes?: number;
  maxResponseBytes?: number;
}

export interface DesktopRpcHandlerOptions extends DesktopRpcPolicy {
  handle(request: Request): Promise<Response>;
}

export interface DesktopRpcTransportOptions extends DesktopRpcPolicy {
  request(
    input: DesktopRpcRequest,
    signal?: AbortSignal,
  ): Promise<DesktopRpcResponse>;
}

export interface ShortcutDefinition {
  id: string;
  label: string;
  defaultAccelerator: string;
}

export interface Shortcut extends ShortcutDefinition {
  accelerator: string;
}

export interface ShortcutPolicy {
  isMac: boolean;
  /** Reserved bindings/actions belong to each app, not this package. */
  reserved: readonly string[];
}

export type RpcRequest = DesktopRpcRequest;

export type RpcResponse = DesktopRpcResponse;

export interface FolderLocation {
  id: string;
  label: string;
  path: string;
  activePath: string;
  editable: boolean;
  description?: string;
}

export interface FolderSnapshot {
  folders: FolderLocation[];
  restartRequired: boolean;
}

export type UpdateStatus =
  | "disabled"
  | "idle"
  | "checking"
  | "current"
  | "available"
  | "downloading"
  | "downloaded"
  | "installing"
  | "error";

export interface UpdateState {
  version: string;
  status: UpdateStatus;
  availableVersion?: string;
  message: string;
}

export interface DesktopServerOptions {
  applicationDirectory: string;
  rendererDirectory?: string;
  development?: boolean;
  origin: string;
  capability: string;
  getIdentityId: () => string | null;
}

export interface UserProfileIdentity {
  id: string;
  name: string;
  username?: string;
  email?: string;
  image?: string;
  emailVerified?: boolean;
}

export interface UserProfileCache {
  ssoUserId: string;
  name: string;
  username: string | null;
  email: string | null;
  image: string | null;
  emailVerified: boolean | null;
  createdAt: number;
  syncedAt: number;
}

export interface DesktopRequestContext extends DesktopServerOptions {
  receiveAuthCallback: (url: string) => boolean;
  getUserProfile: (identityId: string) => UserProfileCache | null;
}

export interface DownloadOption {
  id: string;
  platform: "macos" | "windows" | "linux";
  architecture: "arm64" | "x64";
  label: string;
  description: string;
  url: string | null;
}
