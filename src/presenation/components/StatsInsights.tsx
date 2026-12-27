import { useId, useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import type { DailyDeclare } from "../../domain/models/DailyDeclare";
import { DECLARE_TYPE_LABELS, type DeclareType } from "../../domain/models/DeclareType";
import { computeStats, type StatsGroupBy, type StatsResult } from "../../domain/util/statsAggregation";
import {
  getChange, getLeaderboard, getPeriodValue, getPreviousRange, getTrendPoints,
  type TrendMetric,
} from "../../domain/util/statsInsights";
import styles from "../style/StatsInsights.module.css";

const COLORS: Record<DeclareType, string> = {
  general: "#7768d8", work: "#168786", learning: "#c07a16", evaluation: "#c34f86",
};
const W = 1000, H = 300, LEFT = 58, RIGHT = 24, TOP = 24, BOTTOM = 42;
const PLOT_W = W - LEFT - RIGHT, PLOT_H = H - TOP - BOTTOM;
const number = (value: number) => value.toLocaleString(undefined, { maximumFractionDigits: 2 });
const day = (key: string) => format(parseISO(key), "dd MMM yy");

interface Props {
  declarations: DailyDeclare[];
  stats: StatsResult;
  types: DeclareType[];
  groupBy: StatsGroupBy;
}

export default function StatsInsights({ declarations, stats, types, groupBy }: Props) {
  const [metric, setMetric] = useState<TrendMetric>("total");
  const [chart, setChart] = useState<"line" | "stacked">("line");
  const [inspected, setInspected] = useState<number | null>(null);
  const [limit, setLimit] = useState(5);
  const titleId = useId();
  const descriptionId = useId();
  const points = useMemo(() => getTrendPoints(stats.rows, metric), [stats.rows, metric]);
  const leaders = useMemo(() => getLeaderboard(stats.rows, metric, limit), [stats.rows, metric, limit]);
  const previous = useMemo(() => {
    const range = getPreviousRange(stats.summary);
    return range ? computeStats(declarations, range, types, groupBy) : null;
  }, [declarations, stats.summary, types, groupBy]);
  const currentValue = metric === "total" ? stats.summary.totalHours : stats.summary.averagePerCalendarDay;
  const previousValue = previous
    ? metric === "total" ? previous.summary.totalHours : previous.summary.averagePerCalendarDay
    : 0;
  const change = getChange(currentValue, previousValue);
  const unit = metric === "total" ? "h" : "h/day";
  const mean = points.length
    ? metric === "total"
      ? points.reduce((sum, point) => sum + point.value, 0) / points.length
      : stats.summary.averagePerCalendarDay
    : 0;
  const ceiling = Math.max(1, ...points.map((point) => Math.max(point.value, point.rolling)), mean) * 1.15;
  const x = (index: number) => LEFT + PLOT_W * (index + 0.5) / points.length;
  const y = (value: number) => TOP + PLOT_H - value / ceiling * PLOT_H;
  const path = (rolling: boolean) => points
    .map((point, index) => `${index ? "L" : "M"}${x(index)},${y(rolling ? point.rolling : point.value)}`)
    .join(" ");
  const activeIndex = Math.max(0, Math.min(inspected ?? points.length - 1, points.length - 1));
  const active = points[activeIndex];
  const labels = [...new Set([0, Math.floor((points.length - 1) / 2), points.length - 1])]
    .filter((index) => index >= 0);

  return (
    <section className={styles.insights} aria-label="Productivity insights">
      <header className={styles.heading}>
        <div>
          <p className={styles.eyebrow}>YOUR PRODUCTIVITY, OVER TIME</p>
          <h2>Find your rhythm</h2>
          <p className={styles.muted}>Uses the date range, types and grouping above. Everything here runs locally.</p>
        </div>
        <div className={styles.switch} aria-label="Chart and ranking metric">
          <button aria-pressed={metric === "total"} onClick={() => setMetric("total")}>Total hours</button>
          <button aria-pressed={metric === "dailyAverage"} onClick={() => setMetric("dailyAverage")}>Hours / day</button>
        </div>
      </header>

      <div className={styles.comparison}>
        <div>
          <span className={styles.muted}>Selected range · {metric === "total" ? "total" : "daily average"}</span>
          <strong>{number(currentValue)} <small>{unit}</small></strong>
        </div>
        <div>
          <span className={styles.muted}>Previous {stats.summary.calendarDays} calendar days</span>
          <strong>{previous ? number(previousValue) : "—"} <small>{unit}</small></strong>
          {previous && <span className={styles.caption}>{day(previous.summary.start)} – {day(previous.summary.end)}</span>}
        </div>
        <div>
          <span className={styles.muted}>Change</span>
          <strong className={change.difference > 0 ? styles.positive : change.difference < 0 ? styles.negative : ""}>
            {previous ? `${change.difference > 0 ? "+" : ""}${number(change.difference)}` : "—"} <small>{unit}</small>
          </strong>
          <span className={styles.caption}>{previous && previous.summary.declaredDays > 0
            ? change.percent !== null ? `${change.percent > 0 ? "+" : ""}${change.percent}% vs previous range` : "Previous range has zero hours"
            : "No declarations in previous range; no % comparison"}</span>
        </div>
      </div>
      <p className={styles.note}>Comparisons use equal calendar-day windows, including days with no entry.
        {" "}Hours/day makes partial weeks and months easier to compare.
        {previous && previous.summary.declaredDays === 0 && " The earlier window may be before you started tracking."}
      </p>

      <div className={styles.chartHeader}>
        <h3>Productivity trend <span className={styles.badge}>{groupBy} by {groupBy}</span></h3>
        <div className={styles.switch} aria-label="Chart style">
          <button aria-pressed={chart === "line"} onClick={() => setChart("line")}>Trend line</button>
          <button aria-pressed={chart === "stacked"} onClick={() => setChart("stacked")}>Type breakdown</button>
        </div>
      </div>
      {points.length === 0 ? <p className={styles.empty}>Choose a valid date range to see a trend.</p> : (
        <>
          <div className={styles.chartScroll}>
            <svg viewBox={`0 0 ${W} ${H}`} className={styles.chart} role="img"
              aria-labelledby={`${titleId} ${descriptionId}`}
              onPointerMove={(event) => {
                const bounds = event.currentTarget.getBoundingClientRect();
                const svgX = (event.clientX - bounds.left) / bounds.width * W;
                setInspected(Math.max(0, Math.min(points.length - 1, Math.floor((svgX - LEFT) / PLOT_W * points.length))));
              }}
              onPointerLeave={() => setInspected(null)}
            >
              <title id={titleId}>Productivity by {groupBy} in {unit}</title>
              <desc id={descriptionId}>Chronological {chart === "line" ? "trend line" : "stacked type bars"}.
                A dashed line marks the selected range average. Use the period slider below for exact values, or read the data table.</desc>
              {[0, 1, 2, 3, 4].map((tick) => {
                const value = ceiling * tick / 4;
                return <g key={tick}>
                  <line x1={LEFT} x2={W - RIGHT} y1={y(value)} y2={y(value)} className={styles.gridLine} />
                  <text x={LEFT - 10} y={y(value) + 4} textAnchor="end" className={styles.axis}>{number(value)}</text>
                </g>;
              })}
              {chart === "line" ? <>
                <path d={`${path(false)} L${x(points.length - 1)},${y(0)} L${x(0)},${y(0)} Z`} className={styles.area} />
                <path d={path(false)} className={styles.totalLine} />
                <path d={path(true)} className={styles.rollingLine} />
                {points.length === 1 && <circle cx={x(0)} cy={y(points[0].value)} r={5} className={styles.dot} />}
              </> : points.map((point, index) => {
                let base = 0;
                const barWidth = PLOT_W / points.length * 0.72;
                return <g key={point.row.key}>{types.map((type) => {
                  const hours = point.row.typeTotals[type] ?? 0;
                  const value = metric === "total" ? hours : hours / point.row.calendarDays;
                  const offset = base;
                  base += value;
                  return <rect key={type} x={x(index) - barWidth / 2} y={y(base)} width={barWidth}
                    height={Math.max(0, y(offset) - y(base))} fill={COLORS[type]}>
                    <title>{point.row.label}: {DECLARE_TYPE_LABELS[type]} {number(value)} {unit}</title>
                  </rect>;
                })}</g>;
              })}
              <line x1={LEFT} x2={W - RIGHT} y1={y(mean)} y2={y(mean)} className={styles.meanLine} />
              {active && <g>
                <line x1={x(activeIndex)} x2={x(activeIndex)} y1={TOP} y2={y(0)} className={styles.cursor} />
                <circle cx={x(activeIndex)} cy={y(active.value)} r={5} className={styles.dot} />
              </g>}
              {labels.map((index) => <text key={index} x={x(index)} y={H - 12}
                textAnchor={index === 0 ? "start" : index === points.length - 1 ? "end" : "middle"}
                className={styles.axis}>{day(points[index].row.start)}</text>)}
            </svg>
          </div>
          <div className={styles.legend}>
            {chart === "line" ? <>
              <span><i className={styles.totalSwatch} />Selected types</span>
              <span><i className={styles.rollingSwatch} />Trailing 4 periods (available periods at start)</span>
            </> : types.map((type) => <span key={type}><i style={{ background: COLORS[type] }} />{DECLARE_TYPE_LABELS[type]}</span>)}
            <span><i className={styles.meanSwatch} />Range average · {number(mean)} {unit}</span>
          </div>
          {active && <div className={styles.inspector}>
            <label>
              Inspect period
              <input aria-label="Inspect chart period" type="range" min={0} max={points.length - 1}
                value={activeIndex} onChange={(event) => setInspected(Number(event.target.value))} />
            </label>
            <div className={styles.inspectedValues}>
              <strong>{active.row.label} · {number(active.value)} {unit}</strong>
              <span className={styles.muted}>{active.row.calendarDays} calendar days · {active.row.declaredDays} declared</span>
              {types.map((type) => <span key={type} style={{ borderColor: COLORS[type] }}>
                {DECLARE_TYPE_LABELS[type]} {number(metric === "total"
                  ? active.row.typeTotals[type] ?? 0
                  : (active.row.typeTotals[type] ?? 0) / active.row.calendarDays)} {unit}
              </span>)}
            </div>
          </div>}
        </>
      )}

      <div className={styles.chartHeader}>
        <div><h3>Personal leaderboard</h3><p className={styles.muted}>Your best {groupBy}s in the filtered range · ranked by {metric === "total" ? "total hours" : "hours per calendar day"}.</p></div>
        <label className={styles.limit}>Show
          <select aria-label="Leaderboard size" value={limit} onChange={(event) => setLimit(Number(event.target.value))}>
            <option value={5}>Top 5</option><option value={10}>Top 10</option>
          </select>
        </label>
      </div>
      {!leaders.length ? <p className={styles.empty}>No productive hours in this selection yet.</p> : (
        <ol className={styles.leaderboard}>
          {leaders.map((row, index) => <li key={row.key}>
            <span className={index === 0 ? styles.winner : styles.rank}>{String(index + 1).padStart(2, "0")}</span>
            <div className={styles.leaderInfo}>
              <strong>{row.label}</strong>
              <span className={styles.caption}>{row.calendarDays} calendar days · {row.declaredDays} declared</span>
              <div className={styles.leaderTrack}><div style={{ width: `${getPeriodValue(row, metric) / getPeriodValue(leaders[0], metric) * 100}%` }} /></div>
            </div>
            <strong className={styles.score}>{number(getPeriodValue(row, metric))}<small>{unit}</small></strong>
          </li>)}
        </ol>
      )}
      <p className={styles.note}>Zero-hour periods are not ranked. Ties show the latest period first.
        Periods at range edges may be partial; their exact dates and day counts are shown.</p>
    </section>
  );
}
