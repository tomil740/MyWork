# Product

## Purpose

A personal productivity time tracker for one user (the owner). Each day you record how many productive hours you spent, split into four types. The app then shows how you are doing per week and across all time, so you can compare a day or a week against your own average.

It is not a multi-user product. Registration exists, but the app is intended for personal use only.

## Core concepts

- **Daily declaration**: one record per calendar date with four values, in hours (0.1 granularity):
  - **general**: productive time that is not work (side projects, etc.)
  - **work**: productive work time
  - **learning**: study time (new; tracked from December 2026)
  - **evaluation**: evaluation time (new; tracked from December 2026)
- Older records only have `general` and `work`; a missing value counts as 0. Old records are never rewritten in bulk.
- **Day total**: `general + work + learning + evaluation` (for old records this is still `general + work`).
- **Week**: Sunday to Saturday.
- **Declared day**: a date that has a saved record in the database (even if all values are 0). Dates that were never saved count as zero but are not "declared".

## Screens

| Route | Screen | What it does |
| --- | --- | --- |
| `/` | Weeks summary | All-time statistics header, then a list of week cards (newest first), about 6 weeks per page, with a "Get More..." button for older weeks. Clicking a week opens it in the Live View. Guests see a "please log in" message. |
| `/LiveView` | Live week (current) | Every day of the current week. Each day can be edited (pencil, then save icon) with +/- 0.1 buttons or a 1 to 11 picker per type. A week summary card sits on top. |
| `/LiveView/:WeekDate` | Live week (any week) | Same as above for the week containing `WeekDate`. Past weeks are editable too. |
| `/Stats` | Stats (read only) | Loads a browser-session snapshot of your declarations and slices it locally by date range, type and grouping (day, week or month). Shows summaries, trend charts, a personal leaderboard, type breakdown and a detail table. "Refresh" fetches a fresh snapshot; revisiting Stats reuses it. Guests see a "please log in" message. |
| `/Login`, `/Register` | Auth | Email and password via Firebase Auth. |

When logged in, the top bar shows links to **Weeks** (`/`), **This week** (`/LiveView`) and **Stats** (`/Stats`), and the user name; tap the name once to reveal "Logout", tap again within 1 second to log out.

## Numbers and how they are defined

These are the definitions the code currently uses. Changing any of them is a product decision, not just a refactor.

**Week card** (in the weeks list):
- *Total This Week* = sum of day totals in the week.
- *Daily Average* = week total ÷ number of declared days in that week.

**Live View summary card**:
- *Total This Week* = same as above.
- *Daily Average* = week total ÷ number of days shown (this includes empty, unsaved days). This is different from the week card definition; see the known issues in [technical.md](./technical.md#known-issues-and-quirks).

**All-time header** (top of `/`):
- *Average work day* = all-time total ÷ number of declared days.
- *Average week, total* = (all-time total ÷ calendar days since the first declaration) × 7.

**Day color in the Live View** (compared to the all-time average per calendar day):
- 100% or more: success
- 50% to 99%: warning
- below 50%: danger

All of the above use the day total over all four types.

**Stats screen** (`/Stats`). Days are local calendar dates; weeks run Sunday to Saturday. The range is inclusive and its end is clamped to today. Only the selected types count toward totals.
- Range presets: *This week* (Sunday to today), *Last 7 days* (today and the 6 days before), *Last 4 weeks* (Sunday three weeks ago to today; default), *This month*, *Last 3 months* (first day of the month two months ago to today), *This year*, *All time* (first declaration to today), or custom from/to dates.
- *Total hours* = sum of selected types over declarations in the range.
- *Calendar days* = days in the range. *Declared days* = declarations in the range (whatever their values or the selected types).
- *Average per calendar day* = total ÷ calendar days. *Average per declared day* = total ÷ declared days. *Average per week* = average per calendar day × 7.
- *Best day* = the date with the highest total (latest date on a tie); none if every day is 0.
- *Per-type totals* with *share* = type total ÷ total.
- *Rows*: one per day, week or month in the range, newest first, including empty periods. Each shows per-type totals, total, declared days, and average per calendar day. Periods cut by the range edges only count the days inside the range. The bar is proportional to the largest row total.
- Totals and averages show 2 decimals, shares 1 decimal; averages divide the rounded total.
- *Trend*: chronological line or stacked per-type bars, controlled by the same range/type/grouping filters. Toggle total hours or hours per calendar day; use the period slider for exact values. A dashed line marks the range average; the trend line also shows a trailing average of up to four periods (daily averages weighted by their calendar-day counts).
- *Previous range*: immediately preceding equal-length calendar-day window, using the same selected types. Zero-entry days count as zero. No percentage is shown against a zero baseline. Comparisons before tracking began are marked as having no declarations.
- *Personal leaderboard*: top 5 or 10 periods within the filtered range, ranked by the chart metric (total hours or hours/calendar day); zero-hour periods excluded, most recent first on ties. Group by Day/Week/Month to rank days/weeks/months. Partial edge periods show their date spans and day counts.
- All interactions above use the loaded snapshot without additional Firebase queries. Recent edits elsewhere appear after **Refresh**. A full browser reload or logout clears the in-memory snapshot.

## Non-goals (current)

- Multi-user or sharing features
- Targets or goals configured in the app (the comparison is against your own average only)
- Offline-first editing
