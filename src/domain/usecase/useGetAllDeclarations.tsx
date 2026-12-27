import { useCallback, useEffect, useRef, useState } from "react";
import { formatISO } from "date-fns";
import { statsSnapshotCache } from "../../data/local/statsSnapshotCache";
import { getAllDeclarations } from "../../data/remote/DeclariesRemoteDao";
import type { DailyDeclare } from "../models/DailyDeclare";
import { castToDate } from "../util/DateUtils";
import { getDeclareValues } from "../util/declareValues";

async function fetchDeclarations(uid: string): Promise<DailyDeclare[]> {
  const serverList = await getAllDeclarations(uid);
  return serverList.map((item) => ({
    date: formatISO(castToDate(item.date), { representation: "date" }),
    ...getDeclareValues(item),
  }));
}

export function useGetAllDeclarations() {
  const [declarations, setDeclarations] = useState<DailyDeclare[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [loadedAt, setLoadedAt] = useState<number | null>(null);
  const latestRequestRef = useRef(0);
  const loadedUidRef = useRef<string | null>(null);

  useEffect(() => {
    const invalidateRequest = () => {
      ++latestRequestRef.current;
    };
    const unsubscribe = statsSnapshotCache.subscribeToClear(() => {
      invalidateRequest();
      loadedUidRef.current = null;
      setDeclarations([]);
      setLoadedAt(null);
      setLoading(false);
      setError(null);
    });
    return () => {
      unsubscribe();
      invalidateRequest();
    };
  }, []);

  const loadAll = useCallback(async (uid: string, force = false) => {
    const requestId = ++latestRequestRef.current;
    if (loadedUidRef.current !== uid) {
      loadedUidRef.current = uid;
      setDeclarations([]);
      setLoadedAt(null);
    }
    const cached = statsSnapshotCache.getSnapshot(uid);
    if (cached) {
      setDeclarations(cached.data);
      setLoadedAt(cached.loadedAt);
    }
    setLoading(force || !cached);
    setError(null);
    try {
      const snapshot = await statsSnapshotCache.load(uid, fetchDeclarations, force);
      if (
        requestId !== latestRequestRef.current ||
        !snapshot ||
        statsSnapshotCache.getSnapshot(uid) !== snapshot
      ) return;
      setDeclarations(snapshot.data);
      setLoadedAt(snapshot.loadedAt);
    } catch (e) {
      if (requestId === latestRequestRef.current) {
        setError(e instanceof Error ? e : new Error(String(e)));
      }
    } finally {
      if (requestId === latestRequestRef.current) setLoading(false);
    }
  }, []);

  return { declarations, loading, error, loadAll, loadedAt };
}
