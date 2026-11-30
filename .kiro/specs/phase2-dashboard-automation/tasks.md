# Implementation Plan

## Overview

Replace the Phase 1 `HomeScreen` placeholder with a Dashboard (Akun, Produk, Scenario, Log Automation). Order: tooling, exploration test (fails on unfixed code), preservation tests (pass on unfixed code), fix, re-verify both, static checks, checkpoint, manual device check.

## Notes

- Qita by BRI package id, iOS scheme and store URLs are placeholders until the user confirms them. The BRImo App Store URL and iOS scheme are also unconfirmed.
- Only pure logic is unit tested (`PRODUCT_APPS` and `openProductApp`). UI and device behavior are verified manually in task 7.
- Automation data (scenarios, runs, result badges) is deferred to the next phase. Scenario and Log Automation only show "Segera hadir".

Conventions for every task:
- App root is `QAvolution/`. Run commands with `cwd` = `c:\Project_Hackathon_Kiro\QAvolution`.
- Prepend Node to PATH in each command: `$env:PATH = "C:\Users\90187245\nodejs\node-v22.23.4-win-x64;$env:PATH"`.
- Run tests once, never in watch mode: `npx jest --watchAll=false`. Do not start the Expo dev server from a task.
- Do NOT modify `src/screens/LoginScreen.tsx`, `src/services/briam.ts`, `src/services/storage.ts` or `src/theme.ts`.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2", "3"] },
    { "id": 2, "tasks": ["4.1"] },
    { "id": 3, "tasks": ["4.2"] },
    { "id": 4, "tasks": ["4.3"] },
    { "id": 5, "tasks": ["4.4"] },
    { "id": 6, "tasks": ["4.5", "4.6"] },
    { "id": 7, "tasks": ["5"] },
    { "id": 8, "tasks": ["6"] },
    { "id": 9, "tasks": ["7"] }
  ]
}
```

## Tasks

- [x] 1. Set up test tooling
  - Install: `npx expo install jest-expo jest @types/jest -- --save-dev`
  - Install: `npm install --save-dev fast-check`
  - Add script `"test": "jest --watchAll=false"` to `package.json`
  - Add `jest` config to `package.json`: `{ "preset": "jest-expo", "testMatch": ["**/src/**/__tests__/**/*.test.ts"] }`
  - Only pure logic is tested (`src/services/openApp.ts`, `src/config.ts`). No component rendering setup.
  - Create a trivial `src/__tests__/setup.test.ts` that asserts `1 + 1 === 2`, run `npx jest --watchAll=false`, confirm it passes, then delete it
  - _Requirements: 2.11_

- [x] 2. Write bug condition exploration test
  - **Property 1: Bug Condition** - Missing Product Catalog and Open-App Logic
  - **CRITICAL**: This test MUST FAIL on unfixed code. Failure confirms the bug exists.
  - **DO NOT attempt to fix the test or the code when it fails**
  - **NOTE**: This test encodes the expected behavior. It validates the fix when it passes after implementation.
  - **GOAL**: Surface counterexamples showing that the catalog and open-app logic do not exist
  - **Scoped PBT Approach**: The bug is a missing feature (`isBugCondition`: `X.session IS NOT NULL AND X.action IN { ViewMainMenu, ViewAccount, OpenProduct, ViewScenario, ViewAutomationLog }`). Only `OpenProduct` has pure logic to test. Scope the properties to `PRODUCT_APPS` and `openProductApp`. Dashboard, Akun, Scenario and Log Automation are verified manually in task 7.
  - Create `src/__tests__/bugCondition.test.ts` with fast-check properties asserting expectedBehavior from the design. Use a fake `Linking` that has only `openURL` (no `canOpenURL`, or a spy that fails the test if called) and an injected platform:
    - `PRODUCT_APPS` (from `src/config.ts`) includes BRImo with `androidPackage === 'id.co.bri.brimo'` and an entry named `Qita by BRI`
    - For any platform, null or empty package and URL fields, and any `openURL` outcome (resolve, reject, or throw synchronously), `openProductApp` resolves and never throws
    - `openProductApp` returns `ok: true` if and only if at least one `openURL` call resolved
    - Fallback order: recorded `openURL` calls follow Android intent (`intent://#Intent;package=<pkg>;end`), then `market://details?id=<pkg>`, then `playStoreUrl`; iOS `iosScheme`, then `appStoreUrl`. Null or empty targets are skipped, and no call is made after the first success.
    - When every target is null or empty, the result is `ok: false` with message `Tautan toko untuk <nama> belum tersedia.` (contains the app name)
    - When targets exist but all `openURL` calls fail, the result is `ok: false` with message `Tidak dapat membuka <nama>.`
    - `canOpenURL` is never called
  - Run on UNFIXED code: `npx jest --watchAll=false src/__tests__/bugCondition.test.ts`
  - **EXPECTED OUTCOME**: Test FAILS (module `src/services/openApp` and export `PRODUCT_APPS` do not exist). This proves the bug exists.
  - Document counterexamples (for example "Cannot find module '../services/openApp'", "PRODUCT_APPS is undefined") to confirm the root cause is a missing feature
  - Mark the task complete when the test is written, run, and the failure is documented
  - _Requirements: 1.3, 1.4, 2.4, 2.5, 2.6, 2.7, 2.8, 2.10_

- [x] 3. Write preservation property tests (BEFORE implementing fix)
  - **Property 2: Preservation** - Phase 1 Behavior Unchanged
  - **IMPORTANT**: Follow observation-first methodology
  - Non-bug condition: `X.session IS NULL` or the action is not one of the five dashboard actions (login, OTP, errors, session restore, logout, theme)
  - Observe on UNFIXED code: read the current values of `USE_MOCK_BRIAM` (true), `MOCK_CREDENTIALS` (`12345678` / `qavolution123` / `123456`), `BRIAM_BASE_URL`, `BRIAM_REALM_PATH`, `BRIAM_AUTH_SERVICE`
  - Observe on UNFIXED code: compute the SHA-256 of `LoginScreen.tsx`, `briam.ts`, `storage.ts` and `theme.ts` (for example `Get-FileHash -Algorithm SHA256`) and record them in the test as expected values
  - Create `src/__tests__/preservation.test.ts`:
    - Assert the Phase 1 config constants equal the observed values
    - Assert the SHA-256 of each of the four Phase 1 files equals the recorded hash (uses `fs` and `crypto` from Node)
    - fast-check property: for any generated credentials that differ from `MOCK_CREDENTIALS`, the credentials are not equal to the demo credentials (guards that the demo values are not widened). Keep this property simple and pure.
    - Assert `storage.ts` source does not store the password (observed: session holds only `personalNumber`, `tokenId`, `loginAt`)
  - Run on UNFIXED code: `npx jest --watchAll=false src/__tests__/preservation.test.ts`
  - **EXPECTED OUTCOME**: Tests PASS (confirms baseline behavior to preserve)
  - Record in the task notes which Phase 1 flows (demo login, wrong password, wrong OTP, relaunch with session, logout) must be checked manually in task 7
  - Mark the task complete when the tests are written, run, and passing on unfixed code
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

- [x] 4. Fix for missing post-login Dashboard, product catalog and open-app logic

  - [x] 4.1 Add product catalog to config
    - Append `ProductApp` type and `PRODUCT_APPS` to `src/config.ts`. Do not change existing Phase 1 constants.
    - BRImo: `id: 'brimo'`, `androidPackage: 'id.co.bri.brimo'`, `iosScheme: 'brimo://'`, `playStoreUrl: 'https://play.google.com/store/apps/details?id=id.co.bri.brimo'`, `appStoreUrl: null`
    - Qita by BRI: `id: 'qita'`, `androidPackage: ''`, `iosScheme: null`, `playStoreUrl: null`, `appStoreUrl: null`
    - Add a comment `// TODO: konfirmasi` on every Qita placeholder and on BRImo `appStoreUrl` and `iosScheme`
    - **FLAG FOR USER**: the Qita by BRI package id, iOS scheme and store URLs, and the BRImo App Store URL and iOS scheme, are unconfirmed placeholders. Ask the user to confirm them in the checkpoint (task 6).
    - _Bug_Condition: isBugCondition(input) where input.session IS NOT NULL AND input.action = OpenProduct_
    - _Expected_Behavior: result.apps INCLUDES { BRImo, Qita by BRI } read from config (design: Fix Implementation, item 3)_
    - _Preservation: Phase 1 config constants keep their values (design: Preservation Requirements)_
    - _Requirements: 2.4, 3.2_

  - [x] 4.2 Create open-app service
    - Create `src/services/openApp.ts` exporting `OpenResult` and `openProductApp(app, platform = Platform.OS, linking = Linking)`
    - Android: if `androidPackage` is non-empty try `intent://#Intent;package=<pkg>;end`; on rejection try `market://details?id=<pkg>`, then `playStoreUrl` (skip each target that is null or empty)
    - iOS: if `iosScheme` is set try it; on rejection try `appStoreUrl` (skip if null or empty)
    - Never call `canOpenURL`. Call `openURL` in try/catch and treat rejection as "cannot open". Stop after the first success.
    - Return `{ ok: false, message: 'Tautan toko untuk <nama> belum tersedia.' }` when no store target exists, `'Tidak dapat membuka <nama>.'` when targets existed but all failed. Wrap everything so it never throws.
    - _Bug_Condition: isBugCondition(input) where input.action = OpenProduct_
    - _Expected_Behavior: open app, or fall back to the store, or return an Indonesian message, never throw (design: Fix Implementation, item 5)_
    - _Preservation: no Phase 1 file is touched_
    - _Requirements: 2.5, 2.6, 2.7, 2.8, 2.10_

  - [x] 4.3 Create Dashboard UI
    - Create `src/components/TabBar.tsx` and `src/components/AppCard.tsx` (no result badge)
    - Create `src/screens/DashboardScreen.tsx` with props `{ session, onLogout }` and `useState` section (`akun | produk | scenario | log`), no navigation library
    - Use `LinearGradient` with `colors.bg1/bg2/bg3`, `colors.card`, `colors.cardBorder` from `src/theme.ts`, existing Ionicons, Indonesian text only
    - Akun: Personal Number, `loginAt` via `toLocaleString('id-ID')`, Keluar button calling `onLogout`
    - Produk: one `AppCard` per `PRODUCT_APPS` showing the app name and an open action. Tap calls `openProductApp` and shows a failure message inline or via `Alert`.
    - Scenario and Log Automation: each shows the placeholder "Segera hadir" with no data
    - _Bug_Condition: isBugCondition(input) where input.session IS NOT NULL AND input.action IN { ViewMainMenu, ViewAccount, OpenProduct, ViewScenario, ViewAutomationLog }_
    - _Expected_Behavior: result.screen IS Dashboard with menus { Akun, Produk, Scenario, Log Automation }, Akun shows personalNumber, loginTime and Keluar, Scenario and Log show "Segera hadir", no crash (design: Fix Implementation, item 6)_
    - _Preservation: theme colors and dark portrait style kept (3.7)_
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.9, 3.6, 3.7_

  - [x] 4.4 Wire Dashboard into App and platform config
    - In `App.tsx` replace `HomeScreen` import and usage with `DashboardScreen`. Keep session loading, spinner and `logout` unchanged.
    - Delete `src/screens/HomeScreen.tsx` once unused (confirm with a search that nothing imports it)
    - Install `npx expo install expo-build-properties`, add the plugin to `app.json` with `android.manifestQueries` listing the package `id.co.bri.brimo` (and the Qita package once confirmed), and add `ios.infoPlist.LSApplicationQueriesSchemes: ["brimo"]`
    - Expo Go ignores this config. The code must not depend on it (see 4.2).
    - _Bug_Condition: isBugCondition(input) where input.session IS NOT NULL_
    - _Expected_Behavior: Dashboard replaces HomeScreen after login or session restore, with package visibility declared for development and standalone builds (design: Fix Implementation, items 1, 2, 4)_
    - _Preservation: login flow, SecureStore session and logout behavior unchanged (3.1, 3.4, 3.5, 3.6)_
    - _Requirements: 2.1, 2.10, 2.11, 3.1, 3.4, 3.5, 3.6_

  - [x] 4.5 Verify bug condition exploration test now passes
    - **Property 1: Expected Behavior** - Product Catalog and Open-App Logic
    - **IMPORTANT**: Re-run the SAME test from task 2. Do NOT write a new test.
    - The test from task 2 encodes the expected behavior
    - Run: `npx jest --watchAll=false src/__tests__/bugCondition.test.ts`
    - **EXPECTED OUTCOME**: Test PASSES (confirms the bug is fixed)
    - _Requirements: 2.4, 2.5, 2.6, 2.7, 2.8, 2.10_

  - [x] 4.6 Verify preservation tests still pass
    - **Property 2: Preservation** - Phase 1 Behavior Unchanged
    - **IMPORTANT**: Re-run the SAME tests from task 3. Do NOT write new tests.
    - Run: `npx jest --watchAll=false src/__tests__/preservation.test.ts`
    - **EXPECTED OUTCOME**: Tests PASS (confirms no regressions, including unchanged hashes of the four Phase 1 files)
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

- [x] 5. Run static and project health checks
  - Run `npx tsc --noEmit` and fix any type errors in the new files
  - Run `npx expo-doctor` and fix issues related to the new dependencies and `app.json`. Report pre-existing unrelated warnings instead of changing them.
  - Run the full suite once: `npx jest --watchAll=false`
  - _Requirements: 2.10, 2.11_

- [x] 6. Checkpoint - Ensure all tests pass
  - Ensure all tests, `tsc` and `expo-doctor` pass. Ask the user if questions arise.
  - Ask the user to confirm the Qita by BRI package id, iOS scheme and store URLs, and the BRImo App Store URL and iOS scheme, then update `src/config.ts` and the `app.json` queries

- [~] 7. Manual device verification (user)
  - Not run by the agent. The user starts the app with `npx expo start` in `QAvolution/` and opens it in Expo Go 58.
  - Demo login (`12345678` / `qavolution123` / OTP `123456`) lands on the Dashboard with the four menus: Akun, Produk, Scenario, Log Automation
  - Akun shows Personal Number, login time and Keluar. Keluar returns to `LoginScreen`.
  - Scenario and Log Automation each show "Segera hadir"
  - Wrong password and wrong OTP still show the same Indonesian errors as before
  - Produk lists BRImo and Qita by BRI. Tapping BRImo opens it if installed, otherwise opens its Play Store page. Tapping Qita by BRI shows an Indonesian message while its link is unconfirmed. No crash in any case.
  - Close and reopen the app (airplane mode on): session restored and Dashboard shown
  - Optional: in a development build (`npx expo run:android`) confirm the `queries` entries in the generated manifest and `LSApplicationQueriesSchemes` in Info.plist
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.8, 2.9, 2.11, 3.1, 3.3, 3.5, 3.6_
