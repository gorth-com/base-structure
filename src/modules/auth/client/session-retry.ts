import { createAuthRetry } from "./retry";

export function createSessionRetry(
  getSession: () => Promise<{ error?: unknown; data?: unknown }>,
  getStatus: (error: unknown) => number | undefined,
) {
  return createAuthRetry({
    getStatus,
    async refresh() {
      try {
        const result = await getSession();
        return !result.error && Boolean(result.data);
      } catch {
        return false;
      }
    },
  });
}
