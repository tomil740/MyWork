import { after, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

const temp = await mkdtemp(join(tmpdir(), "mywork-insights-"));
after(() => rm(temp, { recursive: true, force: true }));
async function bundle(name) {
  const outfile = join(temp, `${name}.mjs`);
  await build({
    entryPoints: [`src/domain/util/${name}`], outfile,
    bundle: true, platform: "node", format: "esm", logLevel: "silent",
  });
  return import(pathToFileURL(outfile).href);
}
const { computeStats } = await bundle("statsAggregation.tsx");
const { getPreviousRange, getTrendPoints, getLeaderboard, getChange } = await bundle("statsInsights.ts");
const local = (key) => new Date(`${key}T12:00:00`);
const key = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
// Deliberately use old-format declarations without the two new fields.
const records = [
  { date: "2026-11-03", general: 2, work: 4 },
  { date: "2026-11-05", general: 0, work: 0 },
  { date: "2026-11-08", general: 3, work: 7 },
  { date: "2026-11-15", general: 4, work: 6 },
];
const range = { start: local("2026-11-03"), end: local("2026-11-17") };
const today = local("2026-12-27");
const types = ["general", "work", "learning", "evaluation"];
const stats = computeStats(records, range, types, "week", today);

test("previous window has the same inclusive number of calendar days", () => {
  const previous = getPreviousRange(stats.summary);
  assert.equal(stats.summary.calendarDays, 15);
  assert.equal(key(previous.start), "2026-10-19");
  assert.equal(key(previous.end), "2026-11-02");
  assert.equal(getPreviousRange({ ...stats.summary, calendarDays: 0 }), null);
});

test("trend is chronological, has exact values, and never mutates rows", () => {
  const before = JSON.stringify(stats.rows);
  const trend = getTrendPoints(stats.rows, "total");
  assert.deepEqual(trend.map((p) => p.row.calendarDays), [5, 7, 3]);
  assert.deepEqual(trend.map((p) => p.value), [6, 10, 10]);
  assert.deepEqual(trend.map((p) => p.rolling), [6, 8, 26 / 3]);
  assert.equal(JSON.stringify(stats.rows), before);
});

test("rolling daily average weights partial periods by their actual day counts", () => {
  const trend = getTrendPoints(stats.rows, "dailyAverage");
  assert.deepEqual(trend.map((p) => p.value), [1.2, 1.43, 3.33]);
  assert.equal(trend[1].rolling, 16 / 12);
  assert.equal(trend[2].rolling, 26 / 15);
});

test("rolling window has at most four periods, including zero periods", () => {
  const daily = computeStats(records, { start: local("2026-11-03"), end: local("2026-11-08") }, types, "day", today);
  const trend = getTrendPoints(daily.rows, "total");
  assert.equal(trend.length, 6);
  assert.equal(trend[3].rolling, 1.5);
  assert.equal(trend[4].rolling, 0);
  assert.equal(trend[5].rolling, 2.5);
});

test("leaderboard respects metric, deterministic date ties, limit and immutability", () => {
  const before = JSON.stringify(stats.rows);
  assert.deepEqual(getLeaderboard(stats.rows, "total", 2).map((r) => r.start), ["2026-11-15", "2026-11-08"]);
  assert.deepEqual(getLeaderboard(stats.rows, "dailyAverage").map((r) => r.start), ["2026-11-15", "2026-11-08", "2026-11-03"]);
  assert.equal(JSON.stringify(stats.rows), before);
});

test("empty or zero-type selections yield no ranked periods and finite zero trends", () => {
  const zeros = computeStats(records, range, ["learning"], "day", today);
  assert.equal(zeros.summary.totalHours, 0);
  assert.deepEqual(getLeaderboard(zeros.rows, "total"), []);
  assert.ok(getTrendPoints(zeros.rows, "dailyAverage").every((p) => p.value === 0 && p.rolling === 0));
  assert.deepEqual(getTrendPoints([], "total"), []);
});

test("selected categories feed both rankings and the previous-window calculation", () => {
  const filtered = computeStats(records, range, ["general"], "day", today);
  assert.equal(filtered.summary.totalHours, 9);
  assert.equal(getLeaderboard(filtered.rows, "total")[0].total, 4);
  const previous = getPreviousRange(filtered.summary);
  const priorData = [{ date: "2026-11-02", general: 3, work: 99 }];
  const result = computeStats([...records, ...priorData], previous, ["general"], "day", today);
  assert.equal(result.summary.totalHours, 3);
  assert.deepEqual(getChange(filtered.summary.totalHours, result.summary.totalHours), { difference: 6, percent: 200 });
});

test("zero baselines never display Infinity or a misleading percentage", () => {
  assert.deepEqual(getChange(10, 0), { difference: 10, percent: null });
  assert.deepEqual(getChange(0, 0), { difference: 0, percent: null });
  assert.deepEqual(getChange(0, 10), { difference: -10, percent: -100 });
});

test("DST-boundary comparisons use calendar days, not elapsed milliseconds", () => {
  const summary = { ...stats.summary, start: "2026-03-10", calendarDays: 7 };
  const previous = getPreviousRange(summary);
  assert.equal(key(previous.start), "2026-03-03");
  assert.equal(key(previous.end), "2026-03-09");
});
