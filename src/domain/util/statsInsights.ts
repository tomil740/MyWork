import { subDays, parseISO } from "date-fns";
import type { StatsRange, StatsRow, StatsSummary } from "./statsAggregation";

export type TrendMetric = "total" | "dailyAverage";

export function getPeriodValue(row: StatsRow, metric: TrendMetric): number {
  return metric === "total" ? row.total : row.averagePerCalendarDay;
}

export function getPreviousRange(summary: StatsSummary): StatsRange | null {
  if (!summary.calendarDays) return null;
  const end = subDays(parseISO(summary.start), 1);
  return { start: subDays(end, summary.calendarDays - 1), end };
}

export function getTrendPoints(rows: StatsRow[], metric: TrendMetric) {
  const chronological = [...rows].reverse();
  return chronological.map((row, index) => {
    const window = chronological.slice(Math.max(0, index - 3), index + 1);
    // Weight daily averages by actual days, including partial edge periods.
    const total = window.reduce((sum, item) => sum + item.total, 0);
    const days = window.reduce((sum, item) => sum + item.calendarDays, 0);
    const rolling = metric === "total"
      ? total / window.length
      : days > 0 ? total / days : 0;
    return { row, value: getPeriodValue(row, metric), rolling };
  });
}

export function getLeaderboard(rows: StatsRow[], metric: TrendMetric, limit = 5) {
  return rows
    .filter((row) => row.total > 0)
    .slice()
    .sort((a, b) => getPeriodValue(b, metric) - getPeriodValue(a, metric)
      || b.start.localeCompare(a.start))
    .slice(0, limit);
}

export function getChange(current: number, previous: number) {
  return {
    difference: Number((current - previous).toFixed(2)),
    percent: previous > 0 ? Number(((current - previous) / previous * 100).toFixed(1)) : null,
  };
}
