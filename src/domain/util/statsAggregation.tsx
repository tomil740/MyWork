import {
  addDays,
  addMonths,
  addWeeks,
  differenceInCalendarDays,
  endOfMonth,
  endOfWeek,
  format,
  isAfter,
  isSameDay,
  max,
  min,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
  startOfYear,
  subDays,
  subMonths,
  subWeeks,
} from "date-fns";
import type { DeclareType } from "../models/DeclareType";
import type { DailyDeclare } from "../models/DailyDeclare";
import { toHours } from "./declareValues";

export type StatsGroupBy = "day" | "week" | "month";

export type StatsPreset =
  | "thisWeek"
  | "last7Days"
  | "last4Weeks"
  | "thisMonth"
  | "last3Months"
  | "thisYear"
  | "allTime";

export interface StatsRange {
  start: Date;
  end: Date;
}

export interface StatsTypeTotal {
  type: DeclareType;
  total: number;
  sharePercent: number;
}

export interface StatsSummary {
  start: string;
  end: string;
  totalHours: number;
  calendarDays: number;
  declaredDays: number;
  averagePerCalendarDay: number;
  averagePerDeclaredDay: number;
  averagePerWeek: number;
  bestDay: { date: string; total: number } | null;
  typeTotals: StatsTypeTotal[];
}

export interface StatsRow {
  key: string;
  label: string;
  start: string;
  end: string;
  calendarDays: number;
  declaredDays: number;
  typeTotals: Partial<Record<DeclareType, number>>;
  total: number;
  averagePerCalendarDay: number;
}

export interface StatsResult {
  summary: StatsSummary;
  rows: StatsRow[];
}

interface DayAggregate {
  declaredDays: number;
  typeTotals: Partial<Record<DeclareType, number>>;
  total: number;
}

const WEEK_OPTIONS = { weekStartsOn: 0 } as const;

const round = (value: number, digits = 2) => Number(value.toFixed(digits));

export function toDayKey(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

export function getFirstDeclarationDate(
  declarations: DailyDeclare[]
): Date | null {
  if (declarations.length === 0) return null;
  const firstKey = declarations.reduce(
    (first, d) => (d.date < first ? d.date : first),
    declarations[0].date
  );
  return parseISO(firstKey);
}

export function getPresetRange(
  preset: StatsPreset,
  declarations: DailyDeclare[],
  today: Date = new Date()
): StatsRange {
  const end = startOfDay(today);
  switch (preset) {
    case "thisWeek":
      return { start: startOfWeek(end, WEEK_OPTIONS), end };
    case "last7Days":
      return { start: subDays(end, 6), end };
    case "last4Weeks":
      return { start: startOfWeek(subWeeks(end, 3), WEEK_OPTIONS), end };
    case "thisMonth":
      return { start: startOfMonth(end), end };
    case "last3Months":
      return { start: startOfMonth(subMonths(end, 2)), end };
    case "thisYear":
      return { start: startOfYear(end), end };
    case "allTime":
      return { start: getFirstDeclarationDate(declarations) ?? end, end };
  }
}

function getPeriodStart(date: Date, groupBy: StatsGroupBy): Date {
  if (groupBy === "week") return startOfWeek(date, WEEK_OPTIONS);
  if (groupBy === "month") return startOfMonth(date);
  return date;
}

function getPeriodEnd(periodStart: Date, groupBy: StatsGroupBy): Date {
  if (groupBy === "week") return startOfDay(endOfWeek(periodStart, WEEK_OPTIONS));
  if (groupBy === "month") return startOfDay(endOfMonth(periodStart));
  return periodStart;
}

function getNextPeriodStart(periodStart: Date, groupBy: StatsGroupBy): Date {
  if (groupBy === "week") return addWeeks(periodStart, 1);
  if (groupBy === "month") return addMonths(periodStart, 1);
  return addDays(periodStart, 1);
}

function getRowLabel(
  periodStart: Date,
  rowStart: Date,
  rowEnd: Date,
  groupBy: StatsGroupBy
): string {
  if (groupBy === "day") return format(rowStart, "EEE dd/MM/yy");
  if (groupBy === "week") {
    return `${format(rowStart, "dd/MM")} - ${format(rowEnd, "dd/MM/yy")}`;
  }
  const month = format(periodStart, "MMM yyyy");
  const isPartial =
    !isSameDay(rowStart, periodStart) ||
    !isSameDay(rowEnd, getPeriodEnd(periodStart, "month"));
  return isPartial
    ? `${month} (${format(rowStart, "dd/MM")} - ${format(rowEnd, "dd/MM")})`
    : month;
}

function emptyTypeTotals(
  types: readonly DeclareType[]
): Partial<Record<DeclareType, number>> {
  const totals: Partial<Record<DeclareType, number>> = {};
  for (const type of types) totals[type] = 0;
  return totals;
}

/**
 * Declarations must carry `date` as a local `yyyy-MM-dd` key (as the Live View builds it).
 * The range is inclusive, in local days, and `end` is clamped to `today`.
 */
export function computeStats(
  declarations: DailyDeclare[],
  range: StatsRange,
  types: readonly DeclareType[],
  groupBy: StatsGroupBy,
  today: Date = new Date()
): StatsResult {
  const start = startOfDay(range.start);
  const end = min([startOfDay(range.end), startOfDay(today)]);
  const startKey = toDayKey(start);
  const endKey = toDayKey(end);

  if (isAfter(start, end)) {
    return {
      summary: {
        start: startKey,
        end: endKey,
        totalHours: 0,
        calendarDays: 0,
        declaredDays: 0,
        averagePerCalendarDay: 0,
        averagePerDeclaredDay: 0,
        averagePerWeek: 0,
        bestDay: null,
        typeTotals: types.map((type) => ({ type, total: 0, sharePercent: 0 })),
      },
      rows: [],
    };
  }

  const days = new Map<string, DayAggregate>();
  for (const d of declarations) {
    if (d.date < startKey || d.date > endKey) continue;
    let day = days.get(d.date);
    if (!day) {
      day = { declaredDays: 0, typeTotals: emptyTypeTotals(types), total: 0 };
      days.set(d.date, day);
    }
    day.declaredDays += 1;
    for (const type of types) {
      const value = toHours(d[type]);
      day.typeTotals[type] = (day.typeTotals[type] ?? 0) + value;
      day.total += value;
    }
  }

  const rows: StatsRow[] = [];
  let periodStart = getPeriodStart(start, groupBy);
  while (!isAfter(periodStart, end)) {
    const rowStart = max([periodStart, start]);
    const rowEnd = min([getPeriodEnd(periodStart, groupBy), end]);
    const typeTotals = emptyTypeTotals(types);
    let total = 0;
    let declaredDays = 0;

    for (let day = rowStart; !isAfter(day, rowEnd); day = addDays(day, 1)) {
      const aggregate = days.get(toDayKey(day));
      if (!aggregate) continue;
      declaredDays += aggregate.declaredDays;
      total += aggregate.total;
      for (const type of types) {
        typeTotals[type] =
          (typeTotals[type] ?? 0) + (aggregate.typeTotals[type] ?? 0);
      }
    }

    const calendarDays = differenceInCalendarDays(rowEnd, rowStart) + 1;
    for (const type of types) typeTotals[type] = round(typeTotals[type] ?? 0);
    const roundedTotal = round(total);
    rows.push({
      key: toDayKey(rowStart),
      label: getRowLabel(periodStart, rowStart, rowEnd, groupBy),
      start: toDayKey(rowStart),
      end: toDayKey(rowEnd),
      calendarDays,
      declaredDays,
      typeTotals,
      total: roundedTotal,
      averagePerCalendarDay: round(roundedTotal / calendarDays),
    });
    periodStart = getNextPeriodStart(periodStart, groupBy);
  }
  rows.reverse();

  let rawTotal = 0;
  let declaredDays = 0;
  let bestDay: StatsSummary["bestDay"] = null;
  const rawTypeTotals = emptyTypeTotals(types);
  for (const [date, day] of days) {
    rawTotal += day.total;
    declaredDays += day.declaredDays;
    for (const type of types) {
      rawTypeTotals[type] = (rawTypeTotals[type] ?? 0) + (day.typeTotals[type] ?? 0);
    }
    const isBetter =
      day.total > 0 &&
      (!bestDay ||
        day.total > bestDay.total ||
        (day.total === bestDay.total && date > bestDay.date));
    if (isBetter) bestDay = { date, total: day.total };
  }

  // Averages divide the rounded total so float noise from summation order cannot flip the last digit.
  const totalHours = round(rawTotal);
  const calendarDays = differenceInCalendarDays(end, start) + 1;

  return {
    summary: {
      start: startKey,
      end: endKey,
      totalHours,
      calendarDays,
      declaredDays,
      averagePerCalendarDay: round(totalHours / calendarDays),
      averagePerDeclaredDay:
        declaredDays > 0 ? round(totalHours / declaredDays) : 0,
      averagePerWeek: round((totalHours / calendarDays) * 7),
      bestDay: bestDay ? { date: bestDay.date, total: round(bestDay.total) } : null,
      typeTotals: types.map((type) => {
        const typeTotal = rawTypeTotals[type] ?? 0;
        return {
          type,
          total: round(typeTotal),
          sharePercent: rawTotal > 0 ? round((typeTotal / rawTotal) * 100, 1) : 0,
        };
      }),
    },
    rows,
  };
}
