import type { DailyDeclare } from "../../domain/models/DailyDeclare";

export interface StatsSnapshot<T> {
  data: T;
  loadedAt: number;
}

interface CacheEntry<T> {
  snapshot?: StatsSnapshot<T>;
  inFlight?: Promise<StatsSnapshot<T> | null>;
}

// Memory only: snapshots last until explicit refresh, logout, or page reload.
export function createStatsSnapshotCache<T>() {
  const entries = new Map<string, CacheEntry<T>>();
  const clearListeners = new Set<() => void>();

  return {
    getSnapshot(uid: string): StatsSnapshot<T> | null {
      return entries.get(uid)?.snapshot ?? null;
    },

    load(
      uid: string,
      loader: (uid: string) => Promise<T>,
      force = false
    ): Promise<StatsSnapshot<T> | null> {
      let entry = entries.get(uid);
      // Share pending work even across hook instances and StrictMode effects.
      if (entry?.inFlight) return entry.inFlight;
      if (!force && entry?.snapshot) return Promise.resolve(entry.snapshot);

      if (!entry) {
        entry = {};
        entries.set(uid, entry);
      }
      const requestEntry = entry;
      requestEntry.inFlight = Promise.resolve()
        .then(() => loader(uid))
        .then(
          (data) => {
            // clear() invalidates pending work, including same-uid re-logins.
            if (entries.get(uid) !== requestEntry) return null;
            const snapshot = { data, loadedAt: Date.now() };
            requestEntry.snapshot = snapshot;
            return snapshot;
          },
          (error: unknown) => {
            if (entries.get(uid) !== requestEntry) return null;
            throw error;
          }
        )
        .finally(() => {
          // A failure leaves the previous snapshot intact and permits retry.
          requestEntry.inFlight = undefined;
        });
      return requestEntry.inFlight;
    },

    subscribeToClear(listener: () => void): () => void {
      clearListeners.add(listener);
      return () => {
        clearListeners.delete(listener);
      };
    },

    clear(): void {
      entries.clear();
      for (const listener of clearListeners) listener();
    },
  };
}

export const statsSnapshotCache = createStatsSnapshotCache<DailyDeclare[]>();
