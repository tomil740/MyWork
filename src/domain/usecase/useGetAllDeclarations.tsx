import { useCallback, useRef, useState } from "react";
import { formatISO } from "date-fns";
import { getAllDeclarations } from "../../data/remote/DeclariesRemoteDao";
import type { DailyDeclare } from "../models/DailyDeclare";
import { castToDate } from "../util/DateUtils";
import { getDeclareValues } from "../util/declareValues";

export function useGetAllDeclarations() {
  const [declarations, setDeclarations] = useState<DailyDeclare[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const latestRequestRef = useRef(0);
  const loadedUidRef = useRef<string | null>(null);

  const loadAll = useCallback(async (uid: string) => {
    const requestId = ++latestRequestRef.current;
    if (loadedUidRef.current !== uid) {
      loadedUidRef.current = uid;
      setDeclarations([]);
    }
    setLoading(true);
    setError(null);
    try {
      const serverList = await getAllDeclarations(uid);
      if (requestId !== latestRequestRef.current) return;
      setDeclarations(
        serverList.map((item) => ({
          date: formatISO(castToDate(item.date), { representation: "date" }),
          ...getDeclareValues(item),
        }))
      );
    } catch (e) {
      if (requestId === latestRequestRef.current) setError(e as Error);
    } finally {
      if (requestId === latestRequestRef.current) setLoading(false);
    }
  }, []);

  return { declarations, loading, error, loadAll };
}
