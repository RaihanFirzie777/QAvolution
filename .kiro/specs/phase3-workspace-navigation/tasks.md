# Implementation Plan: Phase 3 Workspace Navigation

## Overview

The plan builds Phase 3 bottom-up in TypeScript (the language of the design). It starts by installing AsyncStorage and adding the additive config and types. Next come the pure modules (sprint calculator, ids, seed, selectors, mutations), each followed by its property-based tests. The persistence adapter and Profile_Service follow, both with injectable dependencies. The StoreProvider and the UI tabs come after that. Then `App.tsx` renders `MainMenuScreen` in place of `DashboardScreen`. Last, the Phase 2 `DashboardScreen`/`TabBar` are removed, but only if nothing imports them and no existing test depends on them.

All test sub-tasks, including property-based tests, are required in this plan. None of them is marked optional.

## Conventions (apply to every task)

- App root: `c:\Project_Hackathon_Kiro\QAvolution`. Every script starts with `$env:PATH = "C:\Users\90187245\nodejs\node-v22.23.4-win-x64;$env:PATH"` and `$env:CI = '1'`.
- Use `npx.cmd` / `npm.cmd`, because PowerShell blocks `npx.ps1`. Install AsyncStorage with `npx.cmd expo install @react-native-async-storage/async-storage`.
- The local terminal often returns no output. Run commands through a `.ps1` script in `c:\Project_Hackathon_Kiro\scripts` with `powershell -NoProfile -ExecutionPolicy Bypass -File <script>` as a background process. Redirect the output to a log file in `c:\Project_Hackathon_Kiro`, then read the log. Follow the pattern of `c:\Project_Hackathon_Kiro\scripts\task5-checks.ps1`, which runs tsc, expo-doctor and jest and writes `task5-checks.log` with `... EXIT $LASTEXITCODE` markers.
- Run Jest once only (`npx.cmd jest --watchAll=false`, optionally with a path filter). Never use watch mode. Do not start the Expo dev server.
- Do NOT modify `src/screens/LoginScreen.tsx`, `src/services/briam.ts`, `src/services/storage.ts` or `src/theme.ts`. Keep every existing constant in `src/config.ts` unchanged. `src/__tests__/preservation.test.ts` checks these files and constants.
- Jest `testMatch` is `**/src/**/__tests__/**/*.test.ts`, so new test files must be `.ts` files (not `.tsx`) under a `__tests__` folder inside `src`.
- Pure modules take injected dependencies (`now`, `holidays`, `StorageLike`, `fetchImpl`) so their tests need neither AsyncStorage nor the network. Only modules that import AsyncStorage directly rely on the official Jest mock `@react-native-async-storage/async-storage/jest/async-storage-mock`, registered in a Jest setup file.
- Property tests use `fast-check` with `fc.assert(fc.property(...), { numRuns: 100 })` or more. Each test carries the tag comment `// Feature: phase3-workspace-navigation, Property {n}: {property text}`. Each property gets its own test file so property tests can run in parallel.
- All user-facing text is Indonesian, except product names and the module names from the menu tree (Req 1.7). Styles come from `src/theme.ts` (Req 1.6).

## Tasks

- [x] 1. Install AsyncStorage and add the shared foundation
  - [x] 1.1 Install AsyncStorage, register the Jest mock and create the check scripts
    - Create `c:\Project_Hackathon_Kiro\scripts\phase3-install.ps1`. It runs `npx.cmd expo install @react-native-async-storage/async-storage` in the app root and logs to `c:\Project_Hackathon_Kiro\phase3-install.log`. Run the script in the background and confirm from the log that the dependency was added to `package.json`
    - Create `QAvolution/jest.setup.ts` that calls `jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'))`. Add `"setupFiles": ["./jest.setup.ts"]` to the `jest` section of `package.json`, keeping the `preset` and `testMatch` entries unchanged
    - Create `c:\Project_Hackathon_Kiro\scripts\phase3-checks.ps1`, modeled on `task5-checks.ps1`. It runs `tsc --noEmit`, `expo-doctor` and `jest --watchAll=false`, logs to `c:\Project_Hackathon_Kiro\phase3-checks.log` with EXIT markers, and accepts an optional Jest path filter argument
    - _Requirements: 11.3, 12.2_

  - [x] 1.2 Add the office holiday list to `src/config.ts`
    - Append the exports `OFFICE_HOLIDAYS: string[]` (a placeholder list in `YYYY-MM-DD` format with a comment saying the user maintains it) and `SPRINT_WORKING_DAYS = 14`
    - Do not change any existing constant or `PRODUCT_APPS` entry
    - _Requirements: 4.12, 12.5_

  - [x] 1.3 Create the store types in `src/store/types.ts`
    - Define `RequirementStatus`, `Priority`, `EvidenceStatus`, `ActivityType`, `Requirement`, `TestCase`, `Evidence`, `Activity`, `AppState`, `SprintCounts`, `AnalysisSummary`, `EvidenceCounts`, `TestCaseInput` and `EvidenceInput` exactly as given in the design Data Models section
    - _Requirements: 11.4_

- [x] 2. Implement the sprint calculator
  - [x] 2.1 Implement `src/store/sprint.ts`
    - Implement `parseHolidays` (keeps only entries that match `YYYY-MM-DD` and are valid calendar dates), `isWorkingDay`, `sprintEndDate`, `computeSprintWindow` (14 working days ascending, start at local 00:00:00.000, end at local 23:59:59.999) and `isInSprintWindow`
    - Use device local time throughout. `holidays` defaults to `OFFICE_HOLIDAYS` and the length comes from `SPRINT_WORKING_DAYS`
    - Export a helper that formats a date in Indonesian (`id-ID`) format for the Sprint_Summary
    - _Requirements: 4.2, 4.6, 4.7, 4.8, 4.9, 4.12_

  - [x] 2.2 Write unit tests for the sprint end date in `src/store/__tests__/sprint.examples.test.ts`
    - Working day maps to itself. Saturday, Sunday and a listed holiday map to the latest earlier working day. A holiday on Monday combined with a weekend steps back to Friday
    - _Requirements: 4.6, 4.7_

  - [x] 2.3 Write property test in `src/store/__tests__/sprint.p2.test.ts`
    - **Property 2: Sprint window contains exactly 14 working days**
    - **Validates: Requirements 4.8**

  - [x] 2.4 Write property test in `src/store/__tests__/sprint.p3.test.ts`
    - **Property 3: Sprint window working days are valid**
    - **Validates: Requirements 4.9**

  - [x] 2.5 Write property test in `src/store/__tests__/sprint.p5.test.ts`
    - **Property 5: Holiday inside the window before the end shifts the start back by one working day**
    - **Validates: Requirements 4.10**

  - [x] 2.6 Write property test in `src/store/__tests__/sprint.p6.test.ts`
    - **Property 6: Holiday outside the window does not change the window**
    - **Validates: Requirements 4.11**

  - [x] 2.7 Write property test in `src/store/__tests__/sprint.p7.test.ts`
    - **Property 7: Malformed holiday entries are ignored**
    - **Validates: Requirements 4.12**

- [x] 3. Implement id generation and seed data
  - [x] 3.1 Implement `src/store/ids.ts`
    - Implement `IdSeed` and `nextId(prefix, seed)`. The function returns ids that are unique within a state, and the caller advances the counter
    - _Requirements: 7.4_

  - [x] 3.2 Write property test in `src/store/__tests__/ids.p21.test.ts`
    - **Property 21: Unique id generation**
    - **Validates: Requirements 7.4**

  - [x] 3.3 Implement `src/store/seed.ts`
    - Implement a pure `createSeedData(now: Date): AppState` that contains at least one Requirement, Test_Case, Evidence and Activity for every entry in `PRODUCT_APPS` (BRImo and Qita by BRI), with `activeProductId: null` and `version: STATE_VERSION`
    - Include at least one Requirement without a Test_Case per product so the Analysis_Summary has content
    - _Requirements: 11.1_

  - [x] 3.4 Write unit tests for seed data in `src/store/__tests__/seed.test.ts`
    - Every product has at least one record of each kind, all ids are unique, and every Test_Case and Evidence references an existing parent of the same product
    - _Requirements: 11.1_

- [x] 4. Implement the selectors
  - [x] 4.1 Implement `src/store/selectors.ts`
    - Implement `quickHistory`, `globalHistory`, `sprintSummary` (using `isInSprintWindow`), `analysisSummary`, `requirementsWithoutTestCases`, `summaryReport`, `requirementsForProduct`, `testCasesForProduct`, `testCasesForRequirement` and `evidenceForTestCase`
    - Build `quickHistory` from `globalHistory(state, 'aktif')` filtered by product, then take the first 5
    - Sort newest first by `createdAt`, using the id as a stable tie-breaker
    - _Requirements: 3.1, 3.3, 4.1, 4.3, 5.6, 5.7, 6.1, 6.2, 6.3, 6.4, 6.7, 7.1, 8.1, 8.5, 9.2, 9.3, 11.7_

  - [x] 4.2 Write property test in `src/store/__tests__/selectors.p1.test.ts`
    - **Property 1: Quick history matches global history for the active product**
    - **Validates: Requirements 3.1, 3.3**

  - [x] 4.3 Write property test in `src/store/__tests__/selectors.p4.test.ts`
    - **Property 4: Adding another product's record leaves active-product sprint counts unchanged**
    - Also assert the model-based count of Req 4.3: each count equals a direct filter of matching type, product and window
    - **Validates: Requirements 4.3, 4.4**

  - [x] 4.4 Write property test in `src/store/__tests__/selectors.p8.test.ts`
    - **Property 8: Workspace data belongs to the active product**
    - **Validates: Requirements 5.7**

  - [x] 4.5 Write property test in `src/store/__tests__/selectors.p9.test.ts`
    - **Property 9: Analysis counts sum to the requirement total**
    - **Validates: Requirements 6.5**

  - [x] 4.6 Write property test in `src/store/__tests__/selectors.p10.test.ts`
    - **Property 10: Uncovered-requirement list is exactly the untested requirements**
    - **Validates: Requirements 6.6**

  - [x] 4.7 Write property test in `src/store/__tests__/selectors.p14.test.ts`
    - **Property 14: Summary report counts sum to the evidence total**
    - **Validates: Requirements 8.6**

  - [x] 4.8 Write property test in `src/store/__tests__/selectors.p18.test.ts`
    - **Property 18: Aktif and Arsip partition all activities**
    - **Validates: Requirements 9.9**

- [x] 5. Implement the mutations
  - [x] 5.1 Implement `src/store/mutations.ts`
    - Implement `Validated<T>`, `createTestCase`, `recordEvidence`, `archiveActivity`, `restoreActivity` and `setActiveProduct` as pure functions, as specified in the design
    - `createTestCase` rejects a missing or foreign-product Requirement, a blank title, steps with no non-blank entry, and a blank expected result. It returns one Indonesian message per invalid field and leaves the state unchanged. On success it trims the input, drops blank steps, and adds the Test_Case plus an Activity of type "Test case dibuat"
    - `recordEvidence` returns the error "Pilih status hasil" when the status is null. On success it adds the Evidence (with the productId of its Test_Case) plus an Activity of type "Evidence dicatat"
    - `archiveActivity` and `restoreActivity` set the `archived` flag of the matching Activity and leave the rest of the state unchanged
    - _Requirements: 2.2, 7.3, 7.4, 7.5, 7.6, 8.2, 8.3, 8.4, 9.5, 9.6_

  - [x] 5.2 Write unit tests for mutations in `src/store/__tests__/mutations.examples.test.ts`
    - Activity types and products of create and record, the "Pilih status hasil" message, per-field validation messages, `setActiveProduct` with a value and with null
    - _Requirements: 2.2, 7.5, 7.6, 8.3, 8.4_

  - [x] 5.3 Write property test in `src/store/__tests__/mutations.p11.test.ts`
    - **Property 11: Creating a test case round-trips**
    - **Validates: Requirements 7.7**

  - [x] 5.4 Write property test in `src/store/__tests__/mutations.p12.test.ts`
    - **Property 12: Creating a test case increases only the active product's count by one**
    - **Validates: Requirements 7.8**

  - [x] 5.5 Write property test in `src/store/__tests__/mutations.p13.test.ts`
    - **Property 13: Invalid create-form input is rejected**
    - **Validates: Requirements 7.5**

  - [x] 5.6 Write property test in `src/store/__tests__/mutations.p15.test.ts`
    - **Property 15: Recording evidence round-trips**
    - **Validates: Requirements 8.7**

  - [x] 5.7 Write property test in `src/store/__tests__/mutations.p16.test.ts`
    - **Property 16: Archive then restore is identity**
    - **Validates: Requirements 9.7**

  - [x] 5.8 Write property test in `src/store/__tests__/mutations.p17.test.ts`
    - **Property 17: Archiving is idempotent**
    - **Validates: Requirements 9.8**

- [x] 6. Checkpoint - Ensure all tests pass
  - Run `scripts/phase3-checks.ps1` in the background and read `phase3-checks.log`. Confirm that tsc exits 0 and that Jest passes, including `bugCondition.test.ts` and `preservation.test.ts`.
  - Ensure all tests pass, ask the user if questions arise.

- [x] 7. Implement the persistence adapter
  - [x] 7.1 Implement `src/store/persistence.ts`
    - Implement `StorageLike`, `STORAGE_KEY`, `STATE_VERSION`, `serialize`, `deserialize`, `validateState` (checks the version, the array shapes, the enum values and `activeProductId` type), `loadState` and `saveState`. `saveState` rethrows write failures
    - `loadState` seeds and writes the store when it is empty (`seeded: true`), keeps valid data, and reseeds and overwrites the stored value when it is corrupt or invalid
    - Implement `resolveActiveProduct(state)`, which sets `activeProductId` to null when it matches no `PRODUCT_APPS` entry. `loadState` applies it
    - Do not import AsyncStorage here. The storage handle is a parameter
    - _Requirements: 2.4, 2.5, 2.6, 11.1, 11.2, 11.3, 11.4, 11.5, 11.6_

  - [x] 7.2 Write property test in `src/store/__tests__/persistence.p19.test.ts`
    - **Property 19: State serialization round-trips**
    - **Validates: Requirements 11.4**

  - [x] 7.3 Write unit tests for the adapter in `src/store/__tests__/persistence.test.ts`
    - Use a fake in-memory `StorageLike`. Cover: an empty store gets seeded and written; existing valid data is kept; unparseable JSON and invalid shapes are reseeded; a rejected `setItem` propagates from `saveState`; a known active product id is restored; an unknown active product id becomes null
    - _Requirements: 2.5, 2.6, 11.1, 11.2, 11.5, 11.6_

- [x] 8. Implement the Profile_Service
  - [x] 8.1 Implement `src/services/profile.ts`
    - Implement `extractDisplayName(record)`. It takes the first non-empty of `cn`, `displayName`, or `givenName` + `sn` joined by a space. Values may be strings or arrays (first element used). It returns null otherwise
    - Implement `fetchDisplayName(tokenId, { fetchImpl, baseUrl, timeoutMs })`. It sends `POST {BRIAM_BASE_URL}/json/realms/root/users?_action=idFromSession`, then `GET .../users/{encodeURIComponent(id)}`. Both requests carry the header `iPlanetDirectoryPro: <tokenId>` and an `Accept-API-Version` header, and share one `AbortController` with a 10 s total budget (the default)
    - Return null on a non-2xx status, a network error, missing `id`/`_id`, an empty name or a timeout. Never log, persist or embed the tokenId in an error
    - Import `BRIAM_BASE_URL` from `src/config.ts`. Do not touch `briam.ts`
    - _Requirements: 10.5, 10.6, 10.7, 10.8, 10.9, 10.10, 10.11_

  - [x] 8.2 Write property test in `src/services/__tests__/profile.p20.test.ts`
    - **Property 20: Name extraction follows the attribute preference order**
    - **Validates: Requirements 10.9**

  - [x] 8.3 Write unit tests for `fetchDisplayName` in `src/services/__tests__/profile.test.ts`
    - Use a fake `fetch` to cover: the happy-path sequence, method, URLs and header; URL encoding of an id with special characters; null on non-2xx and on a network error for each call; null on a missing id; abort and null after the 10 s budget (fake timers); the tokenId never appears in thrown errors or in `console` output (spy)
    - _Requirements: 10.5, 10.6, 10.7, 10.10, 10.11_

- [x] 9. Checkpoint - Ensure all tests pass
  - Run `scripts/phase3-checks.ps1` in the background and read `phase3-checks.log`. Confirm that tsc exits 0 and the full Jest suite passes.
  - Ensure all tests pass, ask the user if questions arise.

- [x] 10. Implement the StoreProvider and tab bar
  - [x] 10.1 Implement `src/store/StoreProvider.tsx`
    - Create a React context with `{ state, loading, saveError, dispatch }` and a `useStore()` hook. On mount it calls `loadState(AsyncStorage)` once. `dispatch(reduce)` applies the change to the in-memory state and then calls `saveState`
    - On a save failure, keep the in-memory state and set `saveError` to "Data gagal disimpan." Clear the error after the next successful save
    - Accept an optional `storage?: StorageLike` prop that defaults to AsyncStorage
    - _Requirements: 2.4, 2.5, 2.6, 11.1, 11.2, 11.3, 11.6, 11.7_

  - [x] 10.2 Implement `src/components/MainTabBar.tsx`
    - Show the tabs "Dashboard", "Workspace", "History" and "Profil" in this order, with exactly one tab marked selected through `active`/`onChange` props. Use Theme colors and the safe-area bottom inset, following the existing `TabBar.tsx` style. Export the `MainTab` type
    - _Requirements: 1.2, 1.3, 1.4, 1.6_

- [x] 11. Implement the main-menu tabs and screen
  - [x] 11.1 Implement `src/screens/tabs/DashboardTab.tsx`
    - Product_Picker: list every `PRODUCT_APPS` entry with `AppCard`, mark the Active_Product as selected, and set it on tap via `dispatch(s => setActiveProduct(s, id))`. "Buka aplikasi" calls `openProductApp` and shows the returned failure message (Qita by BRI shows "Tautan toko untuk Qita by BRI belum tersedia.")
    - Quick_History: `quickHistory` with type, description and an Indonesian timestamp, or "Belum ada aktivitas" when empty
    - Sprint_Summary: `sprintSummary` over `computeSprintWindow(new Date())`, with the start and end dates in Indonesian format. Recompute every time the tab renders
    - With no Active_Product, show a prompt to choose a product in place of Quick_History and Sprint_Summary
    - _Requirements: 2.1, 2.2, 2.3, 2.7, 2.8, 2.9, 3.1, 3.2, 3.4, 3.5, 4.1, 4.2, 4.5, 12.4_

  - [x] 11.2 Implement `src/screens/tabs/workspace/RequirementAnalyzer.tsx`
    - List Requirements of the Active_Product (id, title, status, priority). Show the Analysis_Summary (per status, per priority, uncovered list). Tapping a Requirement shows its description and linked Test_Cases. Show "Belum ada requirement" when empty
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.7, 6.8_

  - [x] 11.3 Implement `src/screens/tabs/workspace/TestCaseStudio.tsx`
    - List Test_Cases (id, title, Requirement id), or show "Belum ada test case" when empty
    - The create form has a Requirement chooser limited to the Active_Product, a title field, step fields that can be added, and an expected result field. Submitting dispatches `createTestCase`. On validation failure the form stays open and shows the per-field Indonesian messages
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.9_

  - [x] 11.4 Implement `src/screens/tabs/workspace/EvidenceReporting.tsx`
    - Show the Summary_Report (Pass, Fail, Blocked counts). List the Evidence per Test_Case (status, note, Indonesian timestamp)
    - The record form has a status choice and a note field and dispatches `recordEvidence`. It shows "Pilih status hasil" when no status is chosen
    - Show "Buat test case terlebih dahulu di Test Case Studio" when the product has no Test_Cases
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.8_

  - [x] 11.5 Implement `src/screens/tabs/HistoryTab.tsx`
    - Show the "Aktif" and "Arsip" filter, with "Aktif" selected initially. List `globalHistory` with product name, type, description and Indonesian timestamp
    - Each row has an archive or restore action that dispatches `archiveActivity` or `restoreActivity`. Show "Tidak ada aktivitas" when the list is empty
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.10_

  - [x] 11.6 Implement `src/screens/tabs/ProfilTab.tsx`
    - Props: `session`, `onLogout`. On mount call `fetchDisplayName(session.tokenId)`. Show "PN: <personalNumber> - <Display_Name>" on success and "PN: <personalNumber>" otherwise. Show `loginAt` in Indonesian date and time format. The "Keluar" button calls `onLogout`
    - Ignore the result if the component unmounted before the call finished
    - _Requirements: 10.1, 10.2, 10.3, 10.4_

  - [x] 11.7 Implement `src/screens/tabs/WorkspaceTab.tsx`
    - Props: `onOpenDashboard`. With an Active_Product, show the header "Workspace Aktif: <name>" and the modules "1. Requirement Analyzer", "2. Test Case Studio" and "3. Evidence & Reporting" in order. Tapping a module shows it (tasks 11.2–11.4) with a back action to the module list
    - Reset the open module when the Active_Product changes
    - With no Active_Product, show "Pilih produk di Dashboard terlebih dahulu" and an action that calls `onOpenDashboard`
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6_

  - [x] 11.8 Implement `src/screens/MainMenuScreen.tsx`
    - Props: `session`, `onLogout`. Wrap the content in `StoreProvider` and hold `useState<MainTab>('dashboard')`. Render the selected tab content and `MainTabBar` on the Theme gradient background
    - Show a loading indicator while the store loads, and show a banner with `saveError` when it is set
    - Pass `onOpenDashboard={() => setTab('dashboard')}` to `WorkspaceTab`
    - _Requirements: 1.1, 1.3, 1.5, 1.6, 11.6_

- [x] 12. Wire the main menu into the app and retire Phase 2 screens
  - [x] 12.1 Update `App.tsx` to render `MainMenuScreen`
    - Replace the `DashboardScreen` import and usage with `<MainMenuScreen session={session} onLogout={logout} />`. Keep the session gate, the logout function (`clearSession`), `LoginScreen` usage and the StatusBar unchanged
    - _Requirements: 1.1, 1.5, 10.4, 12.1_

  - [x] 12.2 Remove the obsolete `DashboardScreen.tsx` and `TabBar.tsx` if they are unused
    - Search `App.tsx`, `src/**` and the tests for imports of or references to `DashboardScreen` and `TabBar` (excluding the two files themselves and the new `MainTabBar`)
    - Delete `src/screens/DashboardScreen.tsx` and `src/components/TabBar.tsx` only if no import or reference remains, `preservation.test.ts` and `bugCondition.test.ts` do not reference them, and `AppCard.tsx`/`openApp.ts` keep working. Otherwise leave them in place and record why in the task notes
    - _Requirements: 1.5, 12.3_

- [x] 13. Final checkpoint - Ensure all tests pass
  - Run `scripts/phase3-checks.ps1` in the background and read `phase3-checks.log`. Required result: `tsc --noEmit` exits 0, `expo-doctor` reports no issues, and the full Jest suite passes (including `preservation.test.ts`, which shows the four frozen files are byte-identical and the config constants unchanged).
  - Leave manual device verification in Expo Go 58 to the user: login, the 4 tabs, product picker, "Buka aplikasi", workspace modules, create test case, record evidence, archive/restore, profile name from BRIAM, "Keluar".
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Every sub-task is required. No sub-task carries the `*` optional marker, because the user wants the tests run as part of the plan.
- Each property test sub-task names its design property number and the requirement clauses it validates.
- The Workspace modules are split into `src/screens/tabs/workspace/*.tsx` so they can be built in parallel. `WorkspaceTab.tsx` composes them, which matches the role the design gives it.
- UI components are verified manually on device, as the design states. Their logic is covered through the pure selectors and mutations they call.
- The Open Questions stay with the user: the real `OFFICE_HOLIDAYS` dates and the confirmed BRIAM name attribute. `extractDisplayName` already handles every candidate attribute.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3"] },
    { "id": 1, "tasks": ["2.1", "3.1"] },
    { "id": 2, "tasks": ["2.2", "2.3", "2.4", "2.5", "2.6", "2.7", "3.2", "3.3"] },
    { "id": 3, "tasks": ["3.4", "4.1"] },
    { "id": 4, "tasks": ["4.2", "4.3", "4.4", "4.5", "4.6", "4.7", "4.8", "5.1"] },
    { "id": 5, "tasks": ["5.2", "5.3", "5.4", "5.5", "5.6", "5.7", "5.8"] },
    { "id": 6, "tasks": ["6"] },
    { "id": 7, "tasks": ["7.1", "8.1"] },
    { "id": 8, "tasks": ["7.2", "7.3", "8.2", "8.3"] },
    { "id": 9, "tasks": ["9"] },
    { "id": 10, "tasks": ["10.1", "10.2"] },
    { "id": 11, "tasks": ["11.1", "11.2", "11.3", "11.4", "11.5", "11.6"] },
    { "id": 12, "tasks": ["11.7"] },
    { "id": 13, "tasks": ["11.8"] },
    { "id": 14, "tasks": ["12.1"] },
    { "id": 15, "tasks": ["12.2"] },
    { "id": 16, "tasks": ["13"] }
  ]
}
```
