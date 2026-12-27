# Mission: add `learning` and `evaluation` types, add a read-only Stats screen

Branch: `feature/learning-evaluation-stats` (from `production`). `production` auto-deploys on push.

Read first: [product.md](../product.md), [technical.md](../technical.md) (especially "Data safety rules").

## Goals

1. Track two new productive-time types next to `general` and `work`: **`learning`** and **`evaluation`**. They start from now; there is no migration and old documents are never rewritten in bulk.
2. A new read-only **Stats** screen at `/Stats` that loads all of the user's declarations once and lets the user slice them locally by date range, type, and grouping.
3. Nothing that works today may change behavior or numbers for existing data.

## Hard constraints (do not violate)

- Document id stays `{uid}_{YYYY-MM-DD}`. Collection names stay `DailyDeclaries` and `users`. `date` stays a Timestamp at UTC midnight. `getUid` stays `theUid || uid`.
- **Old documents have no `learning` or `evaluation` field.** Every read path must treat a missing or non-numeric value as `0`. Never produce `NaN` or `undefined` in the UI.
- **Write rule:** `setDailyDeclaration` always writes `uid`, `date`, `general`, `work`. It writes `learning` and `evaluation` **only when the value is greater than 0**, and omits them otherwise. It stays a full `setDoc` overwrite, so omitting a field means "0". This keeps saves working even if the production security rules only allow the original four keys.
- Old totals must stay identical: for an old document, day total = `general + work` (the new fields are 0).
- No new npm dependencies. No changes to auth flow, the statistics definitions themselves, or the known issues listed in technical.md (unless a line must change to include the new types).
- Do not introduce new lint errors (`npm run lint` has 11 errors on the baseline; the count must not grow). `npm run build` must pass.

## Part 1: new types end to end

Single source of truth for types:
- New `src/domain/models/DeclareType.tsx` exporting `DECLARE_TYPES = ["general", "work", "learning", "evaluation"] as const`, `type DeclareType`, and display labels (`general`, `work`, `learning`, `evaluation`).
- New util (for example `src/domain/util/declareValues.tsx`):
  - `normalizeDeclare(raw)`: returns an object with all four types as finite numbers (missing becomes 0), keeping `date` (and `uid` if present).
  - `getDayTotal(d)`: sum over `DECLARE_TYPES`, tolerant of missing fields.

Update, replacing every hard-coded `general + work` sum with `getDayTotal` and every type list with `DECLARE_TYPES`:
- `models/DailyDeclare.tsx`: add `learning: number; evaluation: number;`.
- `data/remote/dtoModels/DailyDeclareDto.tsx`: add optional `learning?`, `evaluation?`.
- `data/remote/DeclariesRemoteDao.tsx`: apply the write rule above. Reads may return raw DTOs, but every consumer must normalize.
- `util/createEmptyDeclare.tsx`: all four types at 0.
- `usecase/useGetWeekDeclaries.tsx`: map all four types (normalized).
- `util/getWeekSum.tsx`, `util/getWeeksSum.tsx`: use `getDayTotal`.
- `usecase/useSyncStatistics.tsx`: `daySum` uses `getDayTotal`; add optional `learning?` and `evaluation?` sums to `ArchiveStat` (keep the existing fields, so an old cached archive in localStorage still validates and gives the same numbers).
- `states/LiveWeek.tsx`: `liveweekstate` in localStorage may contain old items without the new fields. Normalize on load (and in `LiveView` before rendering) so `DailyPresentation` never does arithmetic on `undefined`.
- `presenation/components/DailyPresentation.tsx`: render and edit all four types (same +/- 0.1 and 1 to 11 picker). Progress color uses `getDayTotal`. Layout must stay usable on a phone (for example a 2x2 grid).

## Part 2: Stats screen (`/Stats`, read only)

- Route in `core/router/Router.tsx`. Guests see `UnauthorizedReportsMessage`.
- Navigation: when logged in, `TopBar` shows links to **Weeks** (`/`), **This week** (`/LiveView`) and **Stats** (`/Stats`) next to the existing user header. Reuse `ActionButton` or the existing button styles.
- Data: one fetch of all declarations for `getUid(authUser)` through the data layer (reuse `getDeclarationsUntil(endOfToday, uid)` or add `getAllDeclarations(uid)` in `DeclariesRemoteDao`). Normalize, keep in component state only, with a "Refresh" button. No writes anywhere on this screen.
- Pure aggregation in a new `src/domain/util/statsAggregation.tsx` (no React, no Firebase) so it can be checked in isolation:
  - Inputs: normalized declarations, `{ start, end }` (local dates, inclusive), selected types, `groupBy: "day" | "week" | "month"`.
  - Work with local date keys (`yyyy-MM-dd` via date-fns), the same way the Live View turns stored dates into days. Weeks start Sunday.
  - Clamp `end` to today. For "All time", `start` is the first declaration date.
  - Summary: total hours (selected types), calendar days in range, declared days (documents in range), average per calendar day, average per declared day, average per week (= per calendar day x 7), best day (date and total), and per-type totals with share %.
  - Rows: one per period in the range, newest first, including empty periods: label, per-type totals for selected types, total, declared days, average per calendar day in that period (partial periods at the edges use only the days inside the range).
- UI controls:
  - Range presets: This week, Last 7 days, Last 4 weeks (default), This month, Last 3 months, This year, All time, plus custom from/to date inputs.
  - Type checkboxes (all on by default). At least one must stay selected.
  - Group by: Day / Week / Month.
  - Summary cards, a per-type breakdown, and the rows table with a simple CSS bar per row proportional to the largest row total. Keep the existing theme variables (`var(--color-...)`) and CSS modules.

## Part 3: docs

Update `docs/product.md` (types, Stats screen, metric definitions) and `docs/technical.md` (data model optional fields, the write rule, the Stats read cost of one read per document per visit, the local emulator workflow below). Keep both thin.

## Local verification harness (already in the branch)

- `npm run emulators` (or `npm run emulators:strict` for rules that only allow `uid`, `date`, `general`, `work`), then `python3 emulator/seed.py`, then `npm run dev:emulator`.
- Needs Node 22, JDK 25+, and firebase-tools on PATH. On this machine: `export PATH=~/.local/firebase-tools/bin:~/.local/node22/bin:~/.local/jdk25/Contents/Home/bin:$PATH`.
- Seeded users (password `test1234`): `tom@test.dev` (120 old-format days), `alias@test.dev` (`theUid` points to Tom), `other@test.dev` (separate data).

## Manual test plan

Baseline numbers from the old code on seeded data (tom@test.dev), which must be unchanged after the change:
- Home header: Average work day **5.42**, Average week total **30.38**. Week cards newest first: 0/0, 33/5.5, 31/6.2, 33/5.5, 23/4.6, 32/5.33.
- Live View week 20/12 to 26/12: total **33**, daily average **4.71**, with Monday 21/12 general 1.2 and work 7.8.

| # | Check | Expected |
| --- | --- | --- |
| 1 | Home and week cards on old data | Same numbers as baseline |
| 2 | Live View on an old week | Same values; learning and evaluation show 0; no NaN |
| 3 | Stale `liveweekstate` in localStorage without new fields | Renders, no NaN, editing works |
| 4 | Edit an old day: set learning 1.5, save | Document keeps `general` and `work`, adds `learning: 1.5`, no `evaluation` key |
| 5 | Set learning back to 0, save | `learning` key removed; totals back to old values |
| 6 | Strict rules: edit only general/work on a day | Save succeeds |
| 7 | Strict rules: set learning > 0 | Save fails with "Update failed"; existing document unchanged |
| 8 | Stats: All time, all types | Total 651 (plus any test edits), declared days 120, avg per declared day 5.42 |
| 9 | Stats: type filter, range presets, custom range, group by day/week/month | Numbers match a hand count from the seed |
| 10 | Stats as `alias@test.dev` | Same data as Tom |
| 11 | Stats as `other@test.dev` | Only that user's data |
| 12 | `/Stats` as guest | Unauthorized message |
| 13 | `npm run build`, `npm run lint` | Build passes, no new lint errors |

## Verification results (2026-12-27, emulators, seeded data)

All 13 checks passed. Expected Stats values were computed independently in Python from the emulator documents.

| # | Result |
| --- | --- |
| 1 | Home header 5.42 / 30.38 and all six week cards identical to baseline, using an old-format `user-archive-stat` cache |
| 2 | Week 20/12 to 26/12: total 33, average 4.71, per-day values identical; new types show 0 |
| 3 | Hand-injected old-format `liveweekstate`: renders with no NaN; editing works |
| 4 | Same document id (no duplicate); `general` 1.2 and `work` 7.8 kept; `learning: 1.5` added; no `evaluation` key; week total 34.5 |
| 5 | `learning` key removed; document back to its original four keys; week total 33 |
| 6 | Strict rules: `work` change saved (7.8 to 8.3) |
| 7 | Strict rules: learning save shows "Update failed"; document `updateTime` unchanged |
| 8 | All time: 651 / 151 calendar days / 120 declared / 4.31 / 5.42 / 30.18, best day 10 on 15/12; month rows match, including partial Jul and Dec |
| 9 | Last 4 weeks, Last 7 days by day, work only, and custom 03/11 to 17/11 (general + work, clipped week labels) all match; the last checked type cannot be unchecked |
| 10 | Alias user sees Tom's data (654.5 after a 3.5 test entry, 121 declared) |
| 11 | Other user sees only their 14 days (252) |
| 12 | Guest on `/Stats` sees the unauthorized message; nav hidden |
| 13 | Build passes; lint 11 errors (same as baseline) |

Also checked: learning 2 and evaluation 1 saved on today flow into the home week card (3.5) and Stats (57.1% / 28.6%); phone width (390px) layout for day cards and Stats.

Found during testing (pre-existing, not changed): day cards can show a stale cached value until remount; see known issues in technical.md.

## Release

Merge into `production` (auto-deploys) and fast-forward `main`. After deploy, on the live app: check that old weeks look the same, then save one real day with a learning value. If that save fails, the production rules restrict fields, and they need `learning` and `evaluation` allowed. Old-type saves keep working either way.
