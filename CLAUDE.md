# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

50/30/20 Budget Tracker: a static, build-less PWA deployed on GitHub Pages (`/Budget-appliction/` path; `manifest.json` `start_url` depends on it). There is no package.json, bundler, linter, or test suite. To run it, serve the directory over HTTP (e.g. `python -m http.server`) and open `index.html`; Firebase Auth popups won't work from `file://`.

`GEMINI.md` holds detailed architecture docs (Firestore schema, calculation formulas, import/export flow, security rules). Read it before large changes. `README.md` is outdated: it still claims localStorage-only storage, but the app now uses Firebase Auth and Firestore.

## Architecture

- **`index.html` is the whole app** (~6.7k lines): CSS, markup, and one `<script type="module">` starting around line 3581. Firebase v10.8.0 and Chart.js come from CDNs, with no local modules. Expect to navigate with search (function names such as `updateDashboard`, `renderHeatmap`, `listenToTransactions`, `calculateSettlements`, `parsePayPalCSV`, `evaluateMath`).
- **Data flow:** `onAuthStateChanged` → `initializeUserData` (loads `/users/{uid}`: `currency`, `monthlyIncomes` keyed `YYYY-MM`, `tripMembers`, `tripName`) → `onSnapshot` listeners on `users/{uid}/transactions` and `users/{uid}/tripExpenses` → `updateDashboard()` / `updateTripDashboard()` re-derive everything (budgets, Chart.js donuts, tables, heatmap) from in-memory arrays. Writes go straight to Firestore, and the UI updates only via the snapshot listeners.
- **Month scoping:** all figures are filtered by `tx.date` prefix `YYYY-MM` for the active month. Monthly income is locked once set for a month.
- **Category sub-limits** (`categoryLimits`) are hardcoded in JS, not stored in Firestore.
- **`sw.js`** is a no-op service worker, present only for installability. It does no caching, so there are no cache-busting concerns.

## Firebase config (gotcha)

`firebase-config.js` is gitignored and defines `window.firebaseConfig`. If it's missing or has a placeholder key, `resolveFirebaseConfig()` falls back to a config saved in `localStorage` (`budget_firebase_config`) through an in-app modal. Don't commit `firebase-config.js`. Don't add HTTP-referrer restrictions to the Firebase API key, because that breaks Google sign-in.

## Local settings

`.claude/settings.json` is tracked in git but currently shows as deleted in the working tree. It contains a local proxy URL and auth token, so don't re-commit its contents.
