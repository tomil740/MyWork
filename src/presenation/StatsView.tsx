import { useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { format, parseISO } from "date-fns";
import classNames from "classnames";
import CircularProgress from "@mui/material/CircularProgress";
import type { RootState } from "../domain/states/Store";
import { getUid } from "../domain/util/getUid";
import { useGetAllDeclarations } from "../domain/usecase/useGetAllDeclarations";
import {
  DECLARE_TYPES,
  DECLARE_TYPE_LABELS,
  type DeclareType,
} from "../domain/models/DeclareType";
import {
  computeStats,
  getPresetRange,
  toDayKey,
  type StatsGroupBy,
  type StatsPreset,
} from "../domain/util/statsAggregation";
import UnauthorizedReportsMessage from "./components/UnauthorizedReportsMessage";
import StatsInsights from "./components/StatsInsights";
import styles from "./style/StatsView.module.css";

const PRESETS: { value: StatsPreset; label: string }[] = [
  { value: "thisWeek", label: "This week" },
  { value: "last7Days", label: "Last 7 days" },
  { value: "last4Weeks", label: "Last 4 weeks" },
  { value: "thisMonth", label: "This month" },
  { value: "last3Months", label: "Last 3 months" },
  { value: "thisYear", label: "This year" },
  { value: "allTime", label: "All time" },
];

const GROUP_BY_OPTIONS: { value: StatsGroupBy; label: string }[] = [
  { value: "day", label: "Day" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
];

const formatDayKey = (key: string) => format(parseISO(key), "dd/MM/yy");

export default function StatsView() {
  const authUser = useSelector((state: RootState) => state.auth);
  const uid = getUid(authUser);
  const { declarations, loading, error, loadAll, loadedAt } = useGetAllDeclarations();

  const [preset, setPreset] = useState<StatsPreset | "custom">("last4Weeks");
  const [customRange, setCustomRange] = useState({ from: "", to: "" });
  const [types, setTypes] = useState<DeclareType[]>([...DECLARE_TYPES]);
  const [groupBy, setGroupBy] = useState<StatsGroupBy>("week");

  useEffect(() => {
    if (uid) loadAll(uid);
  }, [uid, loadAll]);

  const range = useMemo(
    () =>
      preset === "custom"
        ? { start: parseISO(customRange.from), end: parseISO(customRange.to) }
        : getPresetRange(preset, declarations),
    [preset, customRange, declarations]
  );

  const stats = useMemo(
    () => computeStats(declarations, range, types, groupBy),
    [declarations, range, types, groupBy]
  );

  const maxRowTotal = stats.rows.reduce(
    (largest, row) => Math.max(largest, row.total),
    0
  );
  const todayKey = toDayKey(new Date());

  const handleDateChange = (field: "from" | "to", value: string) => {
    if (!value) return;
    setCustomRange({
      from: toDayKey(range.start),
      to: toDayKey(range.end),
      [field]: value,
    });
    setPreset("custom");
  };

  const toggleType = (type: DeclareType) => {
    setTypes((prev) => {
      if (prev.includes(type)) {
        return prev.length > 1 ? prev.filter((t) => t !== type) : prev;
      }
      return DECLARE_TYPES.filter((t) => t === type || prev.includes(t));
    });
  };

  const { summary } = stats;

  return (
    <div className={styles.container}>
      {authUser === null ? (
        <UnauthorizedReportsMessage />
      ) : (
        <>
          {loading && (
            <div className="loading-overlay">
              <CircularProgress />
            </div>
          )}

          <div className={styles.header}>
            <div>
              <h2 className={styles.title}>Stats</h2>
              <p className={styles.snapshotNote}>
                {loadedAt ? `Browser snapshot · loaded ${format(new Date(loadedAt), "dd MMM, HH:mm")}. ` : ""}
                Filters, charts and rankings use local data. Refresh to include recent edits.
              </p>
            </div>
            <button
              className={styles.button}
              onClick={() => uid && loadAll(uid, true)}
              disabled={loading}
            >
              Refresh
            </button>
          </div>

          {error && <p className={styles.error}>{error.message}</p>}

          <section className={styles.panel}>
            <div className={styles.chips}>
              {PRESETS.map((p) => (
                <button
                  key={p.value}
                  className={classNames(
                    styles.chip,
                    preset === p.value && styles.chipActive
                  )}
                  onClick={() => setPreset(p.value)}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className={styles.dateRow}>
              <label className={styles.dateField}>
                From
                <input
                  type="date"
                  value={toDayKey(range.start)}
                  max={todayKey}
                  onChange={(e) => handleDateChange("from", e.target.value)}
                />
              </label>
              <label className={styles.dateField}>
                To
                <input
                  type="date"
                  value={toDayKey(range.end)}
                  max={todayKey}
                  onChange={(e) => handleDateChange("to", e.target.value)}
                />
              </label>
            </div>

            <div className={styles.typeRow}>
              {DECLARE_TYPES.map((type) => {
                const checked = types.includes(type);
                return (
                  <label key={type} className={styles.checkbox}>
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={checked && types.length === 1}
                      onChange={() => toggleType(type)}
                    />
                    {DECLARE_TYPE_LABELS[type]}
                  </label>
                );
              })}
            </div>

            <div className={styles.chips}>
              <span className={styles.groupLabel}>Group by</span>
              {GROUP_BY_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  className={classNames(
                    styles.chip,
                    groupBy === option.value && styles.chipActive
                  )}
                  onClick={() => setGroupBy(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </section>

          <p className={styles.rangeCaption}>
            {summary.calendarDays > 0
              ? `${formatDayKey(summary.start)} - ${formatDayKey(summary.end)}`
              : "Empty range"}
          </p>

          <section className={styles.cards}>
            <div className={styles.card}>
              <div className={styles.cardLabel}>Total hours</div>
              <div className={styles.cardValue}>{summary.totalHours}</div>
            </div>
            <div className={styles.card}>
              <div className={styles.cardLabel}>Calendar days</div>
              <div className={styles.cardValue}>{summary.calendarDays}</div>
            </div>
            <div className={styles.card}>
              <div className={styles.cardLabel}>Declared days</div>
              <div className={styles.cardValue}>{summary.declaredDays}</div>
            </div>
            <div className={styles.card}>
              <div className={styles.cardLabel}>Avg / calendar day</div>
              <div className={styles.cardValue}>
                {summary.averagePerCalendarDay}
              </div>
            </div>
            <div className={styles.card}>
              <div className={styles.cardLabel}>Avg / declared day</div>
              <div className={styles.cardValue}>
                {summary.averagePerDeclaredDay}
              </div>
            </div>
            <div className={styles.card}>
              <div className={styles.cardLabel}>Avg / week</div>
              <div className={styles.cardValue}>{summary.averagePerWeek}</div>
            </div>
            <div className={styles.card}>
              <div className={styles.cardLabel}>Best day</div>
              <div className={styles.cardValue}>
                {summary.bestDay ? summary.bestDay.total : "-"}
              </div>
              {summary.bestDay && (
                <div className={styles.cardSub}>
                  {formatDayKey(summary.bestDay.date)}
                </div>
              )}
            </div>
          </section>

          <StatsInsights declarations={declarations} stats={stats} types={types} groupBy={groupBy} />

          <section className={styles.panel}>
            {summary.typeTotals.map((typeTotal) => (
              <div key={typeTotal.type} className={styles.breakdownRow}>
                <span className={styles.breakdownLabel}>
                  {DECLARE_TYPE_LABELS[typeTotal.type]}
                </span>
                <div className={styles.barTrack}>
                  <div
                    className={styles.bar}
                    style={{ width: `${typeTotal.sharePercent}%` }}
                  />
                </div>
                <span className={styles.breakdownValue}>
                  {typeTotal.total} ({typeTotal.sharePercent}%)
                </span>
              </div>
            ))}
          </section>

          <div className={styles.tableWrapper}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Period</th>
                  {types.map((type) => (
                    <th key={type}>{DECLARE_TYPE_LABELS[type]}</th>
                  ))}
                  <th>Total</th>
                  <th>Declared</th>
                  <th>Avg / day</th>
                </tr>
              </thead>
              <tbody>
                {stats.rows.map((row) => (
                  <tr key={row.key}>
                    <td>
                      <div className={styles.periodCell}>
                        <div>{row.label}</div>
                        <div className={styles.barTrack}>
                          <div
                            className={styles.bar}
                            style={{
                              width: `${
                                maxRowTotal > 0
                                  ? (row.total / maxRowTotal) * 100
                                  : 0
                              }%`,
                            }}
                          />
                        </div>
                      </div>
                    </td>
                    {types.map((type) => (
                      <td key={type}>{row.typeTotals[type] ?? 0}</td>
                    ))}
                    <td className={styles.totalCell}>{row.total}</td>
                    <td>{row.declaredDays}</td>
                    <td>{row.averagePerCalendarDay}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
