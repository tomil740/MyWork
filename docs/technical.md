# Technical

## Stack

- React 18, TypeScript, Vite 7 (`npm run dev`, `npm run build`, `npm run lint`)
- Firebase JS SDK 11: Auth (email and password) and Firestore. No Cloud Functions, no Storage.
- State: Redux Toolkit (auth, all-time statistics) **and** Recoil (live week, user cache). Both are in use.
- UI: MUI (spinner, snackbar), react-select, CSS modules, light/dark theme in `src/core/theme`.
- date-fns for all week and date math.

Firebase config comes from `.env` (`VITE_FIREBASE_*`, git-ignored). These values are bundled into the client and are public by design; access control relies on Firestore security rules, not on hiding them.

## Layout

```
src/
  core/          router (createBrowserRouter), root layout, theme
  data/
    firebaseConfig.ts          initializes app, exports db and auth
    remote/                    Firestore and Auth access (the only place that talks to Firebase, except TopBar)
    local/loadArchiveStat.tsx  localStorage cache for all-time stats
  domain/
    models/      plain types (DeclareType.tsx: DECLARE_TYPES, the single list of value types)
    usecase/     hooks that call data/ and shape results
    states/      Redux store + slices, Recoil atoms
    util/        week ranges, date conversion, sums, declareValues (normalize, day total),
                 statsAggregation / statsInsights (pure Stats math, no React or Firebase)
  presenation/   pages and components (folder name is misspelled; keep it unless doing a planned rename)
```

Flow: page component, then use-case hook, then `data/remote/*Dao`, then Firestore.

## Firestore data model

This is the contract with the production data. Treat it as fixed.

### `DailyDeclaries/{uid}_{YYYY-MM-DD}`

| Field | Type | Notes |
| --- | --- | --- |
| `uid` | string | Owner id (see "User identity" below) |
| `date` | Timestamp | `new Date("YYYY-MM-DD")`, which is **UTC midnight** of that date |
| `general` | number | hours, 0.1 steps |
| `work` | number | hours, 0.1 steps |
| `learning` | number, optional | hours; absent on all documents saved before December 2026 |
| `evaluation` | number, optional | hours; absent on all documents saved before December 2026 |

- Written by `setDailyDeclaration` with `setDoc` (full overwrite, no merge). One document per user per date, so saving a day again replaces it.
- **Write rule:** `uid`, `date`, `general`, `work` are always written; `learning` and `evaluation` only when greater than 0, otherwise omitted (omitted means 0). Saves that only use the old types therefore still pass security rules that allow just the original four keys. Saving a value above 0 for a new type needs rules that allow those keys.
- **Read rule:** every reader treats a missing or non-numeric value as 0 (`normalizeDeclare`, `getDayTotal` in `domain/util/declareValues.tsx`). Day total = sum over `DECLARE_TYPES`.
- Read by queries on `uid ==` plus a `date` range (or no range, for Stats), ordered by `date desc`. This needs a composite index (`uid` ascending, `date` descending) that exists only in the Firebase console, not in this repo.

### `users/{firebaseAuthUid}`

| Field | Type | Notes |
| --- | --- | --- |
| `name` | string | Display name |
| `uid` | string | Firebase Auth uid |
| `theUid` | string | Optional override, `""` on register |

### User identity

`getUid(user)` returns `user.theUid || user.uid`. All declaration reads and writes use this value. Setting `theUid` on a user document makes that login read and write another uid's data (useful to move to a new login while keeping history). Never drop this fallback.

### Client-side caches (localStorage)

| Key | Content | Lifetime |
| --- | --- | --- |
| `authState` | logged-in user doc + `syncedAt` | until logout; refreshed from Firestore every 24h by `TopBar` |
| `user-archive-stat` | all-time totals up to last Saturday (`learning`/`evaluation` sums optional, so older caches stay valid) | recomputed when stale or uid changes; cleared on logout |
| `liveweekstate` | last viewed live week (normalized on load, since old caches lack the new types) | overwritten on each Live View load |
| `weekssums`, `usersCacheState` | Recoil persisted state | `usersCacheState` never expires |

Caches are disposable. Firestore is the only source of truth.

The Stats snapshot is **memory-only**, keyed by effective uid (`getUid`), with concurrent reads deduplicated. It survives client-side navigation but not a full reload or logout. The screen shows its fetch time. Only the first successful load and explicit **Refresh** read declarations from Firebase; filtering, chart styles/metrics, grouping, comparisons and rankings do not. Failed refreshes keep the last good snapshot and show an error. This deliberately does not auto-refresh after edits on another screen.

`StatsInsights` uses dependency-free SVG charts and the existing normalized declarations. `statsInsights.ts` derives chronological trend points, trailing four-period averages, previous equal-length calendar ranges and top-period rankings. No Firebase write paths or document schemas are changed.

## Data safety rules

Production Firestore holds the full history and the free plan has no managed backups. Any change must follow these rules:

1. **Back up before any change that writes or reads data differently.** Export both collections to JSON first (see "Backup" below).
2. **Do not change the document id format** (`{uid}_{YYYY-MM-DD}`) or the `date` storage format. Old documents would stop being overwritten and duplicates would appear for the same day.
3. **Do not rename collections or fields.** Add new fields as optional and make readers tolerate their absence.
4. **Do not switch `setDoc` to a different id scheme or to `addDoc`.** If new fields are added, use `setDoc(..., { merge: true })` or write every field, so older fields are not lost.
5. **Migrations** must be one-off scripts, idempotent, tested on an exported copy first, and must never delete source documents in the same step.
6. **Keep `getUid` semantics** (`theUid || uid`).
7. **Treat security rules as part of the data contract.** Deploying a rules change can lock you out of the data. Test it before deploying.

### Backup

On the Spark (free) plan, managed Firestore export (`gcloud firestore export`) and scheduled backups are **not available** (they need the Blaze plan). Options that work on Spark:
- A small Node script using `firebase-admin` with a service account key that dumps `DailyDeclaries` and `users` to JSON. Reads count against the daily quota (the whole dataset is roughly one document per day, so it is cheap).
- An in-app "export JSON" button that runs the existing `getDeclarationsUntil(new Date(), uid)` query.

Neither exists yet.

## Firebase free plan (Spark) limits to keep in mind

Approximate daily or monthly limits; check the Firebase pricing page for current numbers.

| Area | Limit | Impact here |
| --- | --- | --- |
| Firestore reads | 50K per day | A full all-time recompute reads every declaration (one per day of history). It runs once per week per device or after logout and login. Stats reads every declaration once per browser session (or after logout/reload) and once per explicit "Refresh"; client-side navigation and chart interactions reuse the snapshot (about 365 reads per fetch per year of history). |
| Firestore writes | 20K per day | One write per day save. Not a concern. |
| Firestore storage | 1 GiB | Not a concern. |
| Backups and PITR | not available | See "Backup" above. |
| Hosting | about 10 GB storage, 360 MB/day transfer | Not a concern for a personal SPA. |
| Cloud Functions | not available on Spark | All logic must stay client-side, or the plan must change. |
| Auth (email/password) | effectively unlimited for this use | |

When a quota is exceeded, Firestore returns errors until the quota resets (midnight Pacific time). It does not bill you or delete data.

## Local emulator workflow

`emulator/` holds a Firebase emulator config (auth on 9099, Firestore on 8080, project `demo-mywork`) and a seed script. Nothing in it touches production.

1. Put Node 22, JDK 25+ and firebase-tools on `PATH`.
2. `npm run emulators` (open rules), or `npm run emulators:strict` (rules that only allow `uid`, `date`, `general`, `work`, to check the write rule).
3. `python3 emulator/seed.py` seeds old-format data and prints the expected all-time numbers.
4. `npm run dev:emulator` runs the app against the emulators (`.env.emulator` switches `firebaseConfig.ts` to them; production builds never connect).

Seeded users (password `test1234`): `tom@test.dev` (120 old-format days), `alias@test.dev` (`theUid` points to Tom), `other@test.dev` (separate data).

Run `npm test` for local trend/ranking calculations and mocked snapshot-cache lifecycle tests. They bundle the actual TypeScript modules using the installed Vite/esbuild toolchain and use Node's built-in test runner; no Firebase connection is needed.

## Hosting and deployment

Pushing the `production` branch deploys the live app automatically; the hosting integration is configured outside this repo. There is **no root `firebase.json` or `.firebaserc`** (`emulator/firebase.json` is for local testing only). Things to know:

- Build with `npm run build`, output goes to `dist/`.
- This is a client-side routed SPA. Hosting needs a rewrite of `**` to `/index.html`, or deep links like `/LiveView/...` return 404 on refresh.
- Firestore security rules and the composite index should be committed (`firestore.rules`, `firestore.indexes.json`) so they are versioned with the code. They currently exist only in the console.

## Known issues and quirks

Recorded as found; not fixed yet.

- **Logout does not sign out of Firebase.** `TopBar` dispatches `clearAuth()` only. `useAuth().logout` (which calls `signOut`) is not used. Auth state is driven by localStorage, not `onAuthStateChanged`.
- **Timezone dependency.** Dates are stored at UTC midnight and turned back into local dates on read. This works in UTC+ zones (Israel) but would show dates shifted by one day in UTC- zones.
- **Two "Daily Average" definitions.** The weeks list divides by declared days; the Live View summary divides by all days shown, including unsaved ones.
- **Saving a day with 0/0 creates a document**, which then counts as a declared day in the "average work day".
- **All-time start date bug.** In `syncStatisticsCore`, the check `archiveDeclarations.length - 1 > 0` means a history of exactly one document falls back to `untilDate` as the start.
- **Optimistic edit without rollback.** If a save fails, the Live View keeps showing the new value, and it is also written to the `liveweekstate` cache.
- **Day cards do not re-sync with fresh data.** `DailyPresentation` copies `daily` into local state once. When the Live View first renders from the `liveweekstate` cache and the server data arrives later, a card can keep showing the cached value until the page remounts (the week summary on top is correct).
- **Two "per week" averages.** The home header's "Average week, total" counts days since the first declaration with a rounded-up partial day; the Stats screen's "Avg / week" counts whole calendar days inclusively. They can differ slightly.
- **Pagination never ends.** `hasMore` is always `true`; "Get More..." keeps producing empty weeks before the first record.
- **Open registration.** Anyone with the URL can register; whether they can read other data depends on the (unversioned) security rules.
- `TopBar` reads Firestore directly, bypassing `data/remote`.
- Leftovers: `fetchDistributers` and `getDailyDeclarePage` (unused, and the latter queries all users' documents), the `latest` npm dependency, a `console.error` debug line in `getDeclarationsUntil`.
- Recoil is no longer maintained. Consolidating on Redux is a reasonable future cleanup.
