# Phase 2 Dashboard Automation Bugfix Design

## Overview

After login, QAvolution renders `HomeScreen`, a placeholder that shows "Login Berhasil" and a Keluar button. There is no dashboard, no menu, no list of apps, and no way to open BRImo or Qita by BRI.

The fix replaces `HomeScreen` with a `DashboardScreen` that has four main menus: Akun, Produk, Scenario and Log Automation. Produk lists the apps from a config file and opens the tapped app if it is installed, otherwise its Play Store page (iOS: URL scheme, then App Store link if configured). If no store link exists, an Indonesian message is shown. Scenario and Log Automation show a "Segera hadir" placeholder only. No new runtime dependency and no navigation library are added. Section switching is a `useState` value inside the dashboard. Phase 1 behavior (login, demo mode, SecureStore session, logout, theme) is untouched.

Design decisions:

| Decision | Choice | Reason |
|---|---|---|
| Navigation | `useState<Section>` with a bottom tab bar, no library | Four flat sections, no deep linking. Avoids new packages and Expo Go compatibility risk. |
| App catalog | `PRODUCT_APPS` in `src/config.ts` | Package ids, schemes and store URLs are easy to change. Qita package id is not confirmed yet. |
| Opening apps | Try `Linking.openURL` directly, fall back to the store on failure | `canOpenURL` returns false in Expo Go because `queries` and `LSApplicationQueriesSchemes` from `app.json` only apply in development or standalone builds. |
| Scenario and Log Automation | Static "Segera hadir" placeholder | Automation data is deferred (see below). |
| Tests | `jest-expo` + `fast-check` for `openProductApp` and the catalog only | Minimal. No component or native tests. |

### Deferred to next phase

Not designed or built in Phase 2: automation data (scenarios, runs, results), local storage of that data, result badges next to each app, the contents of the Scenario and Log Automation menus, and real automation execution (for example Appium or UIAutomator from a host machine).

## Glossary

- **Bug_Condition (C)**: A logged-in user (session not null) performs ViewMainMenu, ViewAccount, OpenProduct, ViewScenario or ViewAutomationLog, and the app has no feature to serve it.
- **Property (P)**: The Dashboard is shown with the four menus, Akun shows session info, Produk lists at least BRImo and Qita by BRI and opens them (or falls back) without crashing, and Scenario and Log Automation show "Segera hadir".
- **Preservation**: Phase 1 behavior: LoginScreen flow, demo credentials, error messages, SecureStore session, logout, theme.
- **Session**: `{ personalNumber, tokenId, loginAt }` from `src/services/storage.ts`.
- **ProductApp**: Config entry for an app in the Produk menu (id, name, Android package, iOS URL scheme, store URLs).
- **`App` in `App.tsx`**: Root component that selects LoginScreen or the post-login screen.
- **`openProductApp`**: New function in `src/services/openApp.ts` that opens an app or falls back to the store.

## Bug Details

### Bug Condition

The bug manifests whenever a session exists. `App.tsx` renders `HomeScreen`, which has no menu, no app list and no open-app mechanism, so every post-login action in the bug condition has no handler.

**Formal Specification:**
```
FUNCTION isBugCondition(X)
  INPUT: X of type AppState (X.session, X.action)
  OUTPUT: boolean

  RETURN X.session IS NOT NULL
         AND X.action IN { ViewMainMenu, ViewAccount, OpenProduct,
                           ViewScenario, ViewAutomationLog }
END FUNCTION
```

### Examples

- Login with 12345678 / qavolution123 / 123456. Expected: Dashboard with 4 menus. Actual: only "Login Berhasil".
- Open Akun. Expected: Personal Number, login time and Keluar. Actual: no such screen.
- Open Produk. Expected: BRImo and Qita by BRI listed. Actual: no list.
- Tap BRImo with the app installed. Expected: BRImo opens. Actual: nothing happens.
- Tap an app that is not installed (or any app in Expo Go, where `canOpenURL` is unreliable). Expected: the Play Store (Android) or App Store (iOS) page opens, with no crash. Actual: nothing happens.
- Open Scenario or Log Automation. Expected: "Segera hadir". Actual: no such menu.
- Edge case: Qita by BRI has an empty package id and no store URL. Expected: message "Tautan toko untuk Qita by BRI belum tersedia." and no crash.

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**
- With no stored session, `LoginScreen` shows with the Personal Number, Password, OTP flow (3.1).
- Demo credentials work without contacting BRIAM, and the Mode Demo box stays (3.2).
- Wrong or empty credentials and OTP show the same Indonesian errors (3.3).
- Login saves only Personal Number, tokenId and loginAt in `expo-secure-store`, never the password (3.4).
- A stored session skips the login screen on relaunch (3.5).
- Keluar clears the session and returns to `LoginScreen` (3.6).
- All screens use `src/theme.ts` colors and gradient in dark portrait mode (3.7).

**Scope:**
All inputs where `X.session IS NULL` or the action is not one of the five dashboard actions are unaffected. This includes:
- Everything on `LoginScreen` and `src/services/briam.ts`
- App launch, session loading and the loading spinner in `App.tsx`
- `storage.ts` and `theme.ts` (not modified)

Expected correct behavior is defined in Property 1 below.

## Hypothesized Root Cause

This is a missing-feature defect, not a regression. The causes are:

1. **Placeholder screen**: `HomeScreen` is an intentional Phase 1 stub ("Akses Jira & Confluence segera hadir"). `App.tsx` routes every session to it.
2. **No navigation structure**: No library or section state exists to host four menus.
3. **No app catalog or open-app logic**: No config for BRImo or Qita by BRI, and no `Linking` code.
4. **Missing platform config**: `app.json` has no Android `queries` or iOS `LSApplicationQueriesSchemes`. In Expo Go this config is ignored anyway, so the runtime must not depend on `canOpenURL`.

## Correctness Properties

Property 1: Bug Condition - Dashboard, Produk and open-app

_For any_ state where the bug condition holds (session not null and action in ViewMainMenu, ViewAccount, OpenProduct, ViewScenario, ViewAutomationLog), the fixed app SHALL show the Dashboard with menus Akun, Produk, Scenario and Log Automation. Akun SHALL show Personal Number, login time and Keluar. Produk SHALL list at least BRImo and Qita by BRI from config. Opening an app SHALL launch it, or fall back to its store page, or show an Indonesian message when no store link exists, and SHALL never throw. Scenario and Log Automation SHALL show "Segera hadir". The Dashboard SHALL work in Expo Go SDK 58 without network access and without relying on `canOpenURL`.

**Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 2.10, 2.11**

Property 2: Preservation - Phase 1 behavior

_For any_ state where the bug condition does NOT hold (no session, or any non-dashboard action such as login, OTP, errors, logout, session restore), the fixed app SHALL behave the same as the original app, preserving the login flow, demo mode, SecureStore session contents and theme.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7**

## Fix Implementation

### Changes Required

Assuming the root cause analysis is correct (missing feature), the fix adds new files and makes small edits to three existing ones.

**File**: `QAvolution/App.tsx`

**Specific Changes**:
1. Replace `HomeScreen` with `DashboardScreen`, passing `session` and `onLogout`. Session loading, spinner and `logout` stay unchanged.
2. Delete `src/screens/HomeScreen.tsx` once it is unused.

**File**: `QAvolution/src/config.ts` (append only; Phase 1 constants unchanged)

3. Add the app catalog:
```ts
export type ProductApp = {
  id: string;
  name: string;
  androidPackage: string;        // '' if not confirmed
  iosScheme: string | null;      // e.g. 'brimo://'
  playStoreUrl: string | null;
  appStoreUrl: string | null;
};
export const PRODUCT_APPS: ProductApp[] = [
  { id: 'brimo', name: 'BRImo', androidPackage: 'id.co.bri.brimo',
    iosScheme: 'brimo://',
    playStoreUrl: 'https://play.google.com/store/apps/details?id=id.co.bri.brimo',
    appStoreUrl: null /* isi bila sudah dikonfirmasi */ },
  { id: 'qita', name: 'Qita by BRI', androidPackage: '' /* belum dikonfirmasi */,
    iosScheme: null, playStoreUrl: null, appStoreUrl: null },
];
```
   Values for Qita, the iOS scheme and the App Store URL are placeholders that must be confirmed. The UI handles null and empty values (see openApp).

**File**: `QAvolution/app.json`

4. Add Android package visibility and iOS query schemes. Expo exposes Android `queries` through the `expo-build-properties` plugin, so the plan is `npx expo install expo-build-properties` with `android.manifestQueries` (or a small config plugin) listing the packages. Add `ios.infoPlist.LSApplicationQueriesSchemes` with `["brimo"]`. Both apply only to development or standalone builds. Expo Go ignores them, which is why the open flow does not depend on `canOpenURL`.

**New file**: `QAvolution/src/services/openApp.ts`

5. `openProductApp(app, platform = Platform.OS, linking = Linking): Promise<OpenResult>` where `OpenResult = { ok: true } | { ok: false; message: string }`. Flow:
   - Android: try `intent://#Intent;package=<androidPackage>;end` via `openURL` (skip if the package is empty). On rejection, try `market://details?id=<pkg>` (skip if the package is empty), then `playStoreUrl` (skip if null or empty).
   - iOS: try `iosScheme` via `openURL` (skip if null). On rejection, try `appStoreUrl` (skip if null or empty).
   - Never call `canOpenURL`; call `openURL` inside try/catch and treat a rejection as "not installed or cannot open".
   - Return `{ ok: true }` as soon as one `openURL` call resolves.
   - If no store target exists, return `{ ok: false, message: 'Tautan toko untuk <nama> belum tersedia.' }`. If targets existed but all failed, return `{ ok: false, message: 'Tidak dapat membuka <nama>.' }`. The function wraps everything in try/catch and never throws.
   - `Linking` and platform are injected so the logic can be unit tested with fakes.

**New files**: `QAvolution/src/screens/DashboardScreen.tsx` and `QAvolution/src/components/` (`TabBar.tsx`, `AppCard.tsx`)

6. `DashboardScreen` holds `section: 'akun' | 'produk' | 'scenario' | 'log'` (default `'produk'`, or a home grid of four menu tiles; tiles and tab bar both set `section`). The `'produk'` section is labelled "Produk". It uses `LinearGradient` with `colors.bg1/bg2/bg3`, `colors.card` and `colors.cardBorder`, same as Phase 1, and all text in Indonesian:
   - Akun: Personal Number, `loginAt` formatted with `toLocaleString('id-ID')`, Keluar button calling `onLogout`.
   - Produk: one `AppCard` per `PRODUCT_APPS` showing the app name and an open action. No result badge. Tap calls `openProductApp`; a failure result shows an inline message or `Alert`.
   - Scenario: "Segera hadir" placeholder.
   - Log Automation: "Segera hadir" placeholder.
   Ionicons are already installed. No new dependencies for the UI.

**Test tooling (dev only)**

7. `npx expo install jest-expo jest @types/jest --dev` and `npm i -D fast-check`. Add `"test": "jest --watchAll=false"` and a `jest` config with `preset: 'jest-expo'`. Only `src/services/openApp.ts` and the `PRODUCT_APPS` catalog are tested, so no component rendering setup is needed.

## Testing Strategy

### Validation Approach

Surface the defect on the unfixed code first, then confirm the fix and that Phase 1 behavior is preserved. Because the bug is a missing feature, exploratory tests on the unfixed code fail at import time or at the assertion level, which still confirms the root cause.

### Exploratory Bug Condition Checking

**Goal**: Show that the unfixed app has no dashboard, catalog or open-app logic, confirming the root cause.

**Test Plan**: Write tests and a manual checklist for the target behaviors and run them on the UNFIXED code.

**Test Cases**:
1. **Catalog Test**: Assert `PRODUCT_APPS` contains BRImo with package `id.co.bri.brimo` and an entry named Qita by BRI (will fail on unfixed code: export missing).
2. **Open App Fallback Test**: Assert `openProductApp` on Android with a rejecting intent calls `market://` next (will fail on unfixed code: module missing).
3. **Open App Edge Test**: `openProductApp` with an app that has no store URL returns a message and does not throw (will fail on unfixed code).
4. **Manual Login Test**: Log in with the demo credentials in Expo Go and observe only "Login Berhasil" (confirms the placeholder).

**Expected Counterexamples**:
- Missing modules and exports; the screen after login contains no menu.
- Cause: `HomeScreen` is a stub and no catalog or open-app code exists.

### Fix Checking

**Goal**: For all inputs where the bug condition holds, the fixed app produces the expected behavior.

**Pseudocode:**
```
FOR ALL X WHERE isBugCondition(X) DO
  result := QAvolution'(X)
  ASSERT no_crash(result)
  IF X.action = ViewMainMenu THEN
    ASSERT result.screen IS Dashboard
       AND result.menus = { Akun, Produk, Scenario, Log Automation }
  IF X.action = ViewAccount THEN
    ASSERT result.shows = { personalNumber, loginTime, Keluar }
  IF X.action = OpenProduct THEN
    ASSERT result.apps INCLUDES { BRImo, Qita by BRI }
       AND ( appOpened OR storePageOpened OR shownIndonesianMessage )
  IF X.action IN { ViewScenario, ViewAutomationLog } THEN
    ASSERT result.shows = "Segera hadir"
END FOR
```

### Preservation Checking

**Goal**: For all inputs where the bug condition does NOT hold, the fixed app behaves like the original.

**Pseudocode:**
```
FOR ALL X WHERE NOT isBugCondition(X) DO
  ASSERT QAvolution(X) = QAvolution'(X)
END FOR
```

**Testing Approach**: Phase 1 files (`LoginScreen.tsx`, `briam.ts`, `storage.ts`, `theme.ts`) are not modified, so preservation is verified by comparing file hashes before and after the fix (for example `git diff --stat` or `Get-FileHash`), plus a unit assertion on the Phase 1 constants in `config.ts`. The only Phase 1 touchpoints are `App.tsx` (screen swap) and the append to `config.ts`. A manual run-through covers the login flows.

**Test Plan**: Record hashes of the four Phase 1 files and observe the Phase 1 flows on the unfixed app first (login, wrong password, wrong OTP, relaunch with session, logout), then repeat after the fix.

**Test Cases**:
1. **File Hash Preservation**: Hashes of `LoginScreen.tsx`, `briam.ts`, `storage.ts` and `theme.ts` are identical before and after the fix.
2. **Config Preservation**: `BRIAM_BASE_URL`, `BRIAM_REALM_PATH`, `BRIAM_AUTH_SERVICE`, `USE_MOCK_BRIAM` and `MOCK_CREDENTIALS` keep their values (simple unit assertion).
3. **Login and Session Preservation (manual)**: Demo login, wrong password and wrong OTP behave and read as before. Relaunch with a stored session goes straight to the post-login screen (now Dashboard). After Keluar the app returns to `LoginScreen` and SecureStore holds no session.

### Unit Tests

- `PRODUCT_APPS` includes BRImo with `id.co.bri.brimo` and Qita by BRI.
- `openProductApp` with fake `Linking` and platform: app opens (ok), openURL rejects then the store opens (ok), no store URL (message), empty Android package skips the intent and `market://`, openURL always rejects (message, no throw).
- iOS: scheme opens (ok), scheme rejects then `appStoreUrl` opens (ok), null scheme goes straight to the App Store link, no App Store link (message).
- `canOpenURL` is never called (fake `Linking` without it, or a spy that fails the test if called).

### Property-Based Tests

- **fast-check, open app never throws**: for any combination of platform, null or empty URL and package fields, and openURL outcomes (resolve, reject, or throw synchronously), `openProductApp` resolves and never throws (Validates Property 1; 2.6, 2.8).
- **fast-check, ok only on success**: the result is `ok: true` if and only if at least one `openURL` call resolved.
- **fast-check, fallback order**: the recorded `openURL` calls follow the order Android intent, `market://`, `playStoreUrl`, and iOS scheme, `appStoreUrl`, with calls stopping after the first success and skipping null or empty targets (Validates 2.5, 2.6, 2.7).
- **fast-check, message when no store link**: when every target is null or empty, the result is `ok: false` with an Indonesian message that contains the app name.

### Integration Tests

Manual in Expo Go on a device (no component test runner is added):
- Demo login lands on Dashboard; the four menus open, Akun shows Personal Number, login time and Keluar, and Keluar returns to login.
- Scenario and Log Automation each show "Segera hadir".
- Produk lists BRImo and Qita by BRI. Tap an installed app: it opens. Tap a not-installed app, or any app in Expo Go: the store opens or an Indonesian message appears, with no crash.
- Kill and reopen the app: the session is restored and the Dashboard shows, with airplane mode on.
- In a development build (`npx expo run:android`), confirm `queries` and `LSApplicationQueriesSchemes` are present in the generated manifest and Info.plist.
