import { useCallback, useState } from "react";
import { formatISO, addDays, isBefore, startOfDay, isAfter } from "date-fns";
import { getWeekDeclarations } from "../../data/remote/DeclariesRemoteDao";
import type { DailyDeclare } from "../models/DailyDeclare";
import { createEmptyDeclare } from "../util/createEmptyDeclare";
import { castToDate } from "../util/DateUtils";
import { getDeclareValues } from "../util/declareValues";

export function useGetWeekDeclarations() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const loadWeekData = useCallback(
    async (start: Date, end: Date, theUid: string) => {
      if (isAfter(end, new Date())) {
        end = new Date();
      }
      setLoading(true);
      setError(null);
      try {
        const serverList = await getWeekDeclarations(start, end, theUid);
        const sorted = serverList.sort(
          (a, b) => castToDate(a.date).getTime() - castToDate(b.date).getTime()
        );

        const resultList: DailyDeclare[] = [];
        let current = start;

        for (const item of sorted) {
          const itemDate = castToDate(item.date);
          while (isBefore(startOfDay(current), startOfDay(itemDate))) {
            resultList.push(
              createEmptyDeclare(formatISO(current, { representation: "date" }))
            );
            current = addDays(current, 1);
          }
          resultList.push({
            date: formatISO(itemDate, { representation: "date" }),
            ...getDeclareValues(item),
          });
          current = addDays(itemDate, 1);
        }

        while (!isAfter(current, end)) {
          resultList.push(
            createEmptyDeclare(formatISO(current, { representation: "date" }))
          );
          current = addDays(current, 1);
        }

        return resultList.reverse();
      } catch (e) {
        setError(e as Error);
        return null;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  return { loadWeekData, loading, error };
}
