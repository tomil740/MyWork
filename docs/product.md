# Product

## Purpose

A personal productivity time tracker for one user (the owner). Each day you record how many productive hours you spent, split into two types. The app then shows how you are doing per week and across all time, so you can compare a day or a week against your own average.

It is not a multi-user product. Registration exists, but the app is intended for personal use only.

## Core concepts

- **Daily declaration**: one record per calendar date with two values, in hours (0.1 granularity):
  - **general**: productive time that is not work (learning, side projects, etc.)
  - **work**: productive work time
- **Day total**: `general + work`.
- **Week**: Sunday to Saturday.
- **Declared day**: a date that has a saved record in the database (even if both values are 0). Dates that were never saved count as zero but are not "declared".

## Screens

| Route | Screen | What it does |
| --- | --- | --- |
| `/` | Weeks summary | All-time statistics header, then a list of week cards (newest first), about 6 weeks per page, with a "Get More..." button for older weeks. Clicking a week opens it in the Live View. Guests see a "please log in" message. |
| `/LiveView` | Live week (current) | Every day of the current week. Each day can be edited (pencil, then save icon) with +/- 0.1 buttons or a 1 to 11 picker per type. A week summary card sits on top. |
| `/LiveView/:WeekDate` | Live week (any week) | Same as above for the week containing `WeekDate`. Past weeks are editable too. |
| `/Login`, `/Register` | Auth | Email and password via Firebase Auth. |

The top bar shows the user name; tap once to reveal "Logout", tap again within 1 second to log out.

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

## Non-goals (current)

- Multi-user or sharing features
- Targets or goals configured in the app (the comparison is against your own average only)
- Offline-first editing
