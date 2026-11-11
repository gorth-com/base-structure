import { AuthError } from "@/modules/auth/interface";
import type { ProofStorage } from "@/modules/auth/server/interface";
import type { DpopReplayStore } from "better-auth/oauth2";

export interface AtomicProofReservation {
  key: string;
  expiresAt: number;
  now: number;
}

export interface AtomicDpopReplayStoreOptions {
  /** The host must reserve atomically in durable storage, including expiry cleanup. */
  reserve: DpopReplayStore["reserve"];
}

/** Preserve the native verifier's clock and Date parameters at the storage boundary. */
export function createAtomicDpopReplayStore(
  options: AtomicDpopReplayStoreOptions,
): DpopReplayStore {
  return {
    async reserve(input) {
      const now = input.now.getTime();
      const expiresAt = input.expiresAt.getTime();
      if (!input.key || input.key.length > 2048 ||
          !Number.isSafeInteger(now) || now < 0 ||
          !Number.isSafeInteger(expiresAt) || expiresAt <= now)
        throw new AuthError("rejected");
      try {
        const reserved = await options.reserve(input);
        if (typeof reserved !== "boolean") throw new Error();
        return reserved;
      } catch {
        throw new AuthError("unavailable");
      }
    },
  };
}

export interface AtomicProofStorageOptions {
  /** Atomic expired-key replacement + insert-if-absent in app-owned durable storage. */
  reserve(input: AtomicProofReservation): Promise<boolean>;
  now?: () => number;
}

export function createAtomicProofStorage(
  options: AtomicProofStorageOptions,
): ProofStorage {
  return {
    async consume(key, expiresAt) {
      const now = (options.now ?? Date.now)();
      if (
        !key ||
        key.length > 2048 ||
        !Number.isSafeInteger(now) ||
        now < 0 ||
        !Number.isSafeInteger(expiresAt) ||
        expiresAt <= now
      )
        throw new AuthError("rejected");
      try {
        const reserved = await options.reserve({ key, expiresAt, now });
        if (typeof reserved !== "boolean") throw new Error();
        return reserved;
      } catch {
        throw new AuthError("unavailable");
      }
    },
  };
}

/** Feed this adapter to Better Auth's request verifier; it is NOT proof verification itself. */
export function createProofReplayStore(
  storage: ProofStorage,
  now: () => number = Date.now,
): DpopReplayStore {
  return {
    async reserve(reservation) {
      const { key } = reservation;
      const expiresAt = reservation.expiresAt.getTime();
      if (
        !key ||
        key.length > 2048 ||
        !Number.isFinite(expiresAt) ||
        expiresAt <= now()
      )
        throw new AuthError("rejected");
      try {
        return await storage.consume(key, expiresAt);
      } catch {
        throw new AuthError("unavailable");
      }
    },
  };
}
