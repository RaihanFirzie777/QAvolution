# Design Document

## Overview

Phase 3 replaces the Phase 2 Dashboard (tabs Akun / Produk / Scenario / Log Automation) with a **Main Menu** that has four bottom tabs: **Dashboard**, **Workspace**, **History** and **Profil**. All feature data (requirements, test cases, evidence, activities, archive state and the active product) lives in a single local data store backed by AsyncStorage, seeded on first run.

The design keeps the Phase 1 files (`LoginScreen.tsx`, `briam.ts`, `storage.ts`, `theme.ts`) byte-identical, keeps the existing `config.ts` constants, and adds only new exports (`OFFICE_HOLIDAYS` and supporting types). No navigation library is introduced; tab and drill-down state are held with `useState`, matching the Phase 2 approach. The shared store is exposed through a React context so every tab reads the same in-memory state.

The core of the design is a set of **pure modules** (sprint calculator, selectors, mutations, id generation, seed data, profile name extraction) that contain all testable logic. These are decoupled from AsyncStorage and from React, so they can be exercised directly by `jest-expo` + `fast-check` without a device. A thin persistence adapter with an injectable storage handle bridges the pure state to AsyncStorage, and the Profile Service takes an injectable `fetch`.

### Scope

- In scope: main-menu navigation, product picker + active product, quick history, sprint summary over 14 working days, the three workspace modules, global history with archive/restore, profile name from BRIAM, local persistence with seed/validation/error handling.
- Out of scope: AI analysis, Jira/Confluence sync, real test automation, confirmed Qita by BRI package id / iOS scheme.

### Research notes (BRIAM / ForgeRock OpenAM)

- The SSO session token is passed to AM REST endpoints in an HTTP header named by the session cookie (default `iPlanetDirectoryPro`); the value is the `tokenId` returned by authentication. Source: [ForgeRock AM — Configuring Realms (REST)](https://backstage.forgerock.com/docs/am/7/setup-guide/sec-rest-realm-rest.html) and [Using the Session Token After Authentication](https://backstage.forgerock.com/docs/am/7.1/authentication-guide/rest-using-ssotokens.html).
- AM REST endpoints are versioned through the optional `Accept-API-Version` header (for example `resource=X.Y`); when omitted the latest version runs. Source: [AM REST API Versioning](https://backstage.forgerock.com/docs/am/7.1/REST-guide/rest-api-versioning.html).
- A resource in a collection is addressed by its id in the path (`/users/{id}`), and the id is the `_id` field of the record. Source: [Introducing REST in AM](https://backstage.forgerock.com/docs/am/7.1/REST-guide/rest-intro.html).
- The exact `Accept-API-Version` value and the attribute that holds the display name (`cn`, `displayName`, or `givenName` + `sn`) are confirmed on the first real call (see requirements Open Questions). The Profile Service sends a conservative `Accept-API-Version` for the users endpoint and tolerates missing attributes.
- Expo Go 58 `fetch` supports custom request headers, so the token can travel in `iPlanetDirectoryPro` without relying on a cookie jar.

*Content from the ForgeRock documentation was rephrased for compliance with licensing restrictions.*

## Architecture

### High-level structure

```mermaid
flowchart TD
  App["App.tsx\nsession gate"] -->|session| MainMenu["MainMenuScreen"]
  App -->|no session| Login["LoginScreen (unchanged)"]

  MainMenu --> Provider["StoreProvider (React context)\nin-memory state + dispatch"]
  Provider --> Persist["persistence adapter\n(injectable storage)"]
  Persist --> AS[("AsyncStorage\nsingle versioned JSON key")]

  MainMenu --> TabBar["MainTabBar\nDashboard | Workspace | History | Profil"]
  MainMenu --> Dashboard["DashboardTab"]
  MainMenu --> Workspace["WorkspaceTab"]
  MainMenu --> History["HistoryTab"]
  MainMenu --> Profil["ProfilTab"]

  Dashboard --> sel["selectors (pure)"]
  Dashboard --> sprint["sprint calculator (pure)"]
  Workspace --> sel
  Workspace --> mut["mutations (pure)"]
  History --> sel
  History --> mut
  Profil --> ProfileSvc["Profile_Service\n(injectable fetch)"]
  ProfileSvc --> name["name extractor (pure)"]

  Dashboard --> openApp["openProductApp (unchanged)"]
  sprint --> cfg["config.ts OFFICE_HOLIDAYS (new export)"]
  mut --> ids["id generation (pure)"]
  Persist --> seed["seed data (pure)"]
```

### State and data flow

- `App.tsx` stays the session gate. On session present it renders `MainMenuScreen` instead of `DashboardScreen`. (The change to `App.tsx` is allowed; only `LoginScreen.tsx`, `briam.ts`, `storage.ts`, `theme.ts` are frozen.)
- `MainMenuScreen` wraps its content in `StoreProvider`. The provider loads persisted state once on mount, holds the `AppState` object and a `dispatch`, and persists after every successful mutation.
- Tab selection is a `useState<MainTab>` in `MainMenuScreen`; the Dashboard tab starts selected (Req 1.1).
- The Workspace drill-down (module list vs. a single module, plus a selected requirement / test case) is local `useState` inside `WorkspaceTab` with a back action (Req 5.3, 5.4).
- Every tab derives what it shows from the shared state via pure **selectors**; writes go through pure **mutations** dispatched to the provider, which then persists.

### Reducer / selector pattern (testability)

All logic operates on a plain `AppState` object:

- **Mutations** are pure functions `(state, input) => { state, ... }` (or a reducer `(state, action) => state`). They never touch AsyncStorage or React.
- **Selectors** are pure functions `(state, ...) => derived` used by the UI and tested directly.
- The **persistence adapter** is the only piece that calls AsyncStorage, and it takes the storage handle as a parameter so tests pass a fake in-memory store.

## Components and Interfaces

### New / changed files

| File | Role |
| --- | --- |
| `App.tsx` | Changed: renders `MainMenuScreen` when a session exists. |
| `src/config.ts` | Changed (additive only): new `OFFICE_HOLIDAYS` export and sprint-related constants; existing constants untouched. |
| `src/screens/MainMenuScreen.tsx` | New. Hosts `StoreProvider`, the active-tab state, header, and the four tab contents + `MainTabBar`. Replaces `DashboardScreen` as the post-login screen. |
| `src/components/MainTabBar.tsx` | New bottom tab bar with Dashboard / Workspace / History / Profil. Replaces `TabBar` usage in the main flow. |
| `src/screens/tabs/DashboardTab.tsx` | New. Product picker, quick history, sprint summary. |
| `src/screens/tabs/WorkspaceTab.tsx` | New. Header + module list + three modules with back action. |
| `src/screens/tabs/HistoryTab.tsx` | New. Global history with Aktif / Arsip filter and archive/restore. |
| `src/screens/tabs/ProfilTab.tsx` | New. PN + BRIAM name, login time, logout. |
| `src/store/types.ts` | New. `AppState` and record types. |
| `src/store/seed.ts` | New. Pure `createSeedData()` per product. |
| `src/store/ids.ts` | New. Pure unique id generation. |
| `src/store/mutations.ts` | New. Pure create / record / archive / restore / set-active-product. |
| `src/store/selectors.ts` | New. Pure derivations for all tabs. |
| `src/store/sprint.ts` | New. Pure sprint calculator. |
| `src/store/persistence.ts` | New. Versioned serialize / deserialize / validate + injectable storage adapter. |
| `src/store/StoreProvider.tsx` | New. React context, load-on-mount, dispatch, save-error surfacing. |
| `src/services/profile.ts` | New. `Profile_Service` with injectable `fetch` + name extractor. |
| `src/components/AppCard.tsx` | Reused as-is for the product picker rows. |
| `src/services/openApp.ts` | Reused as-is for "Buka aplikasi". |
| `src/screens/DashboardScreen.tsx`, `src/components/TabBar.tsx` | Retired from the main flow (may remain in the tree but are no longer rendered). |

### Key interfaces

**Sprint calculator** (`src/store/sprint.ts`)

```ts
export type SprintWindow = {
  startDate: Date;   // 00:00:00.000 local of Sprint_Start_Date
  endDate: Date;     // 23:59:59.999 local of Sprint_End_Date
  workingDays: Date[]; // exactly 14, ascending, local midnights
};

// `holidays` defaults to OFFICE_HOLIDAYS; `now` injectable for tests.
export function isWorkingDay(date: Date, holidays?: string[]): boolean;
export function parseHolidays(raw: string[]): Set<string>; // drops malformed/invalid entries (Req 4.12)
export function sprintEndDate(now: Date, holidays?: string[]): Date; // Req 4.6, 4.7
export function computeSprintWindow(now: Date, holidays?: string[]): SprintWindow; // Req 4.8, 4.9
export function isInSprintWindow(ts: string | number | Date, w: SprintWindow): boolean;
```

**Selectors** (`src/store/selectors.ts`)

```ts
export function quickHistory(state: AppState, productId: string): Activity[]; // ≤5 non-archived, newest first (Req 3)
export function globalHistory(state: AppState, filter: 'aktif' | 'arsip'): Activity[]; // all products, newest first (Req 9)
export function sprintSummary(state: AppState, productId: string, w: SprintWindow): SprintCounts; // Req 4.1, 4.3
export function analysisSummary(state: AppState, productId: string): AnalysisSummary; // per-status, per-priority, uncovered (Req 6)
export function requirementsWithoutTestCases(state: AppState, productId: string): Requirement[]; // Req 6.4, 6.6
export function summaryReport(state: AppState, productId: string): EvidenceCounts; // Pass/Fail/Blocked (Req 8.5, 8.6)
export function testCasesForProduct(state: AppState, productId: string): TestCase[];
export function evidenceForTestCase(state: AppState, testCaseId: string): Evidence[];
```

**Mutations** (`src/store/mutations.ts`)

```ts
export type Validated<T> =
  | { ok: true; value: T }
  | { ok: false; errors: Record<string, string> }; // Indonesian messages

export function createTestCase(
  state: AppState, productId: string, input: TestCaseInput, now: Date, idSeed: IdSeed,
): { state: AppState; result: Validated<TestCase> }; // Req 7.4, 7.5, 7.6, 7.7, 7.8

export function recordEvidence(
  state: AppState, testCaseId: string, input: EvidenceInput, now: Date, idSeed: IdSeed,
): { state: AppState; result: Validated<Evidence> }; // Req 8.2, 8.3, 8.4, 8.7

export function archiveActivity(state: AppState, activityId: string): AppState;   // Req 9.5, 9.8 (idempotent)
export function restoreActivity(state: AppState, activityId: string): AppState;    // Req 9.6, 9.7
export function setActiveProduct(state: AppState, productId: string | null): AppState; // Req 2.2, 2.4
```

**Id generation** (`src/store/ids.ts`)

```ts
export type IdSeed = { counter: number; now: number };
export function nextId(prefix: string, seed: IdSeed): string; // unique within a state (Req 7.4)
```

**Persistence adapter** (`src/store/persistence.ts`)

```ts
export interface StorageLike {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}
export const STORAGE_KEY = 'qavolution.phase3.state';
export const STATE_VERSION = 1;

export function serialize(state: AppState): string;                 // Req 11.4
export function deserialize(raw: string | null): AppState | null;    // null on parse/validation failure (Req 11.5)
export function validateState(value: unknown): value is AppState;

export async function loadState(storage: StorageLike): Promise<{ state: AppState; seeded: boolean }>; // Req 11.1, 11.2, 11.5
export async function saveState(storage: StorageLike, state: AppState): Promise<void>; // throws on write failure (Req 11.6)
```

**Store provider** (`src/store/StoreProvider.tsx`)

```ts
type StoreContextValue = {
  state: AppState;
  loading: boolean;
  saveError: string | null; // Indonesian message when a save fails (Req 11.6)
  dispatch: (reduce: (s: AppState) => AppState) => void; // applies, then persists
};
```

**Profile service** (`src/services/profile.ts`)

```ts
export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

// Total 10s budget across both calls via a single AbortController (Req 10.5).
export async function fetchDisplayName(
  tokenId: string,
  opts?: { fetchImpl?: FetchLike; baseUrl?: string; timeoutMs?: number },
): Promise<string | null>; // null on any failure/timeout/empty (Req 10.2, 10.9, 10.10)

export function extractDisplayName(record: unknown): string | null; // pure (Req 10.8, 10.9)
```

The service:
1. `POST {BRIAM_BASE_URL}/json/realms/root/users?_action=idFromSession` with header `iPlanetDirectoryPro: <tokenId>` and an `Accept-API-Version` header appropriate for the AM users endpoint (Req 10.6).
2. On a user id, `GET {BRIAM_BASE_URL}/json/realms/root/users/{encodeURIComponent(id)}` with the same header (Req 10.7).
3. Passes the record to `extractDisplayName` (Req 10.8).
4. Never logs, returns in an error message, or persists the `tokenId` (Req 10.11).

## Data Models

```ts
// src/store/types.ts

export type RequirementStatus = 'Draft' | 'Aktif' | 'Selesai';
export type Priority = 'Tinggi' | 'Sedang' | 'Rendah';
export type EvidenceStatus = 'Pass' | 'Fail' | 'Blocked';
export type ActivityType = 'Requirement ditambahkan' | 'Test case dibuat' | 'Evidence dicatat';

export type Requirement = {
  id: string;
  productId: string;
  title: string;
  description: string;
  status: RequirementStatus;
  priority: Priority;
  createdAt: string; // ISO 8601
};

export type TestCase = {
  id: string;
  productId: string;
  requirementId: string;
  title: string;
  steps: string[];          // at least one non-blank step
  expectedResult: string;
  createdAt: string;        // ISO 8601
};

export type Evidence = {
  id: string;
  productId: string;
  testCaseId: string;
  status: EvidenceStatus;
  note: string;
  createdAt: string;        // ISO 8601
};

export type Activity = {
  id: string;
  productId: string;
  type: ActivityType;
  description: string;
  createdAt: string;        // ISO 8601
  archived: boolean;
};

export type AppState = {
  version: number;          // STATE_VERSION
  activeProductId: string | null;
  requirements: Requirement[];
  testCases: TestCase[];
  evidence: Evidence[];
  activities: Activity[];
};

export type SprintCounts = {
  requirements: number;
  testCases: number;
  passEvidence: number;
  failEvidence: number;
};

export type AnalysisSummary = {
  byStatus: Record<RequirementStatus, number>;
  byPriority: Record<Priority, number>;
  withoutTestCases: Requirement[];
};

export type EvidenceCounts = Record<EvidenceStatus, number>;

export type TestCaseInput = {
  requirementId: string;
  title: string;
  steps: string[];
  expectedResult: string;
};

export type EvidenceInput = {
  status: EvidenceStatus | null;
  note: string;
};
```

### New `config.ts` exports (additive)

```ts
// Office holidays in device local time, format YYYY-MM-DD. Placeholder — user maintains it.
export const OFFICE_HOLIDAYS: string[] = [
  // '2025-01-01',
];

export const SPRINT_WORKING_DAYS = 14;
```

### Active-product validation on load

On startup, if `activeProductId` is set but matches no `PRODUCT_APPS` entry, it is treated as not selected (Req 2.6). A matching id is restored as the Active_Product (Req 2.5).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

The pure modules (sprint calculator, selectors, mutations, id generation, persistence serialization, profile name extractor) are the units under property-based test. The UI, AsyncStorage I/O and the live BRIAM network calls are not property-tested (they are verified manually on device and with example/mock tests).

### Property 1: Quick history matches global history for the active product

*For any* set of Activities and any Active_Product, the Quick_History list equals the first 5 entries of the "Aktif" global history restricted to that product.

**Validates: Requirements 3.1, 3.3**

### Property 2: Sprint window contains exactly 14 working days

*For any* current date and Office_Holiday_List, `computeSprintWindow` returns exactly 14 working days.

**Validates: Requirements 4.8**

### Property 3: Sprint window working days are valid

*For any* current date and Office_Holiday_List, every date in the sprint window falls on Monday–Friday and is absent from the holiday list.

**Validates: Requirements 4.9**

### Property 4: Adding another product's record leaves active-product sprint counts unchanged

*For any* set of records and any additional record belonging to a different product, every Sprint_Summary count of the Active_Product is unchanged.

**Validates: Requirements 4.4**

### Property 5: Holiday inside the window before the end shifts the start back by one working day

*For any* current date and Office_Holiday_List, adding a working day that lies inside the window and before the Sprint_End_Date to the holiday list moves the Sprint_Start_Date to the latest working day before the previous start, and leaves the Sprint_End_Date unchanged.

**Validates: Requirements 4.10**

### Property 6: Holiday outside the window does not change the window

*For any* current date and Office_Holiday_List, adding a date outside the range from Sprint_Start_Date to Sprint_End_Date to the holiday list leaves the sprint window unchanged.

**Validates: Requirements 4.11**

### Property 7: Malformed holiday entries are ignored

*For any* Office_Holiday_List containing entries that do not match `YYYY-MM-DD` or are not valid calendar dates, the Sprint_Calculator produces the same window as it would from the list with only the valid entries.

**Validates: Requirements 4.12**

### Property 8: Workspace data belongs to the active product

*For any* set of records and any Active_Product, every Requirement, Test_Case and Evidence returned by the workspace selectors belongs to the Active_Product.

**Validates: Requirements 5.7**

### Property 9: Analysis counts sum to the requirement total

*For any* set of Requirements, the sum of the per-status counts equals the total number of Requirements of the Active_Product, and the sum of the per-priority counts equals the same total.

**Validates: Requirements 6.5**

### Property 10: Uncovered-requirement list is exactly the untested requirements

*For any* sets of Requirements and Test_Cases, a Requirement appears in the "without test cases" list exactly when no Test_Case references its identifier.

**Validates: Requirements 6.6**

### Property 11: Creating a test case round-trips

*For any* valid create-form input, creating a Test_Case and then reading the Test_Cases of the Active_Product returns a Test_Case with the submitted title, steps, expected result and linked Requirement.

**Validates: Requirements 7.7**

### Property 12: Creating a test case increases only the active product's count by one

*For any* set of Test_Cases, a valid creation increases the Active_Product's Test_Case count by exactly 1 and leaves other products' Test_Cases unchanged.

**Validates: Requirements 7.8**

### Property 13: Invalid create-form input is rejected

*For any* create-form input missing a linked Requirement, with a blank title, no non-blank step, or a blank expected result, `createTestCase` returns a validation failure and leaves the Test_Cases unchanged.

**Validates: Requirements 7.5**

### Property 14: Summary report counts sum to the evidence total

*For any* set of Evidence, the sum of the Pass, Fail and Blocked counts equals the total number of Evidence of the Active_Product.

**Validates: Requirements 8.6**

### Property 15: Recording evidence round-trips

*For any* valid Evidence input, recording Evidence and then reading the Evidence of its Test_Case returns an Evidence with the submitted status and note.

**Validates: Requirements 8.7**

### Property 16: Archive then restore is identity

*For any* Activity, archiving and then restoring it returns the Activity to its state before archiving.

**Validates: Requirements 9.7**

### Property 17: Archiving is idempotent

*For any* Activity, archiving an already-archived Activity produces the same state as archiving it once.

**Validates: Requirements 9.8**

### Property 18: Aktif and Arsip partition all activities

*For any* set of Activities, the count in the "Aktif" list plus the count in the "Arsip" list equals the total number of Activities.

**Validates: Requirements 9.9**

### Property 19: State serialization round-trips

*For any* valid store state, serializing to the stored string and then deserializing produces an equivalent state.

**Validates: Requirements 11.4**

### Property 20: Name extraction follows the attribute preference order

*For any* user record whose `cn`, `displayName`, `givenName` and `sn` attributes are strings, arrays of strings, empty or absent, `extractDisplayName` returns the first non-empty value of `cn`, `displayName`, or `givenName` + `sn` joined by a space (taking the first element of an array), and returns null when all are empty or absent.

**Validates: Requirements 10.9**

### Property 21: Unique id generation

*For any* sequence of id requests against a state, `nextId` returns identifiers that do not collide with existing record ids.

**Validates: Requirements 7.4**

## Error Handling

- **Open app failure**: `openProductApp` returns `{ ok: false, message }`; the Dashboard product picker shows the returned message, including "Tautan toko untuk Qita by BRI belum tersedia." (Req 2.8, 2.9).
- **Save failure**: `saveState` rejects; `StoreProvider` catches it, keeps the in-memory state, and sets `saveError` to an Indonesian message such as "Data gagal disimpan." which the UI surfaces (Req 11.6).
- **Corrupt stored data**: `deserialize` returns null on parse or validation failure; `loadState` then writes and uses the Seed_Data and continues (Req 11.5).
- **First run / empty store**: `loadState` detects no data and writes Seed_Data with at least one Requirement, Test_Case, Evidence and Activity per product (Req 11.1); existing data is kept otherwise (Req 11.2).
- **Form validation**: `createTestCase` and `recordEvidence` return `Validated` failures with per-field Indonesian messages; the forms stay open (Req 7.5, 8.3).
- **Profile service failures**: any non-2xx status, network error, missing field, empty name, or exceeding the 10s total budget yields `null`, and the Profil tab falls back to "PN: <personalNumber>" (Req 10.2, 10.5, 10.10). The `tokenId` is never logged, surfaced in an error, or persisted (Req 10.11).
- **Invalid holiday entries**: ignored by `parseHolidays`; the sprint still computes from valid entries (Req 4.12).
- **Active product mismatch**: a persisted id not in `PRODUCT_APPS` is treated as unselected; the Dashboard shows the "choose a product" prompt and the Workspace shows "Pilih produk di Dashboard terlebih dahulu" (Req 2.6, 3.5, 5.5).

## Testing Strategy

### Approach

- **Property-based tests** (`fast-check`, already a dev dependency) cover the pure modules listed in Correctness Properties. Each property test runs a minimum of 100 iterations and is tagged with a comment referencing its design property, using the format **Feature: phase3-workspace-navigation, Property {number}: {property_text}**.
- **Example / unit tests** cover specific behaviors and edge cases: seed data shape (one record of each kind per product), Indonesian empty-state messages, the active-product mismatch fallback, and the profile service happy path and timeout using a fake `fetch`.
- **Persistence adapter tests** use a fake in-memory `StorageLike` to exercise load (empty → seeded, valid → kept, corrupt → reseeded) and save-failure propagation without touching AsyncStorage.
- **Profile service tests** inject a fake `fetch` to verify the two-call sequence, the `iPlanetDirectoryPro` header, URL encoding of the id, the 10s `AbortController` budget, and that the `tokenId` never appears in any thrown error or logged output.
- **UI** (tabs, tab bar, product picker, workspace drill-down, forms) is verified manually on a device in Expo Go 58. React/RN component rendering is not property-tested.
- **Existing tests stay green**: `bugCondition.test.ts` (open-app catalog/logic) and `preservation.test.ts` (hashes of the four frozen files plus the config-constant checks) must continue to pass. New work is additive and does not modify those four files or the existing `config.ts` constants. Tests match `**/src/**/__tests__/**/*.test.ts`.

### Why these choices

- The pure sprint/selector/mutation/id/serialization/name-extraction modules have clear "for all inputs" behavior over large input spaces (dates, holiday lists, record sets, user records), so property testing with 100+ generated cases finds edge cases that a few examples would miss.
- AsyncStorage, the live BRIAM network, and React rendering are I/O and environment concerns whose behavior does not vary meaningfully with generated input; they use fakes/mocks and example tests or manual device verification instead of PBT.

### Property test library

The project already includes `fast-check` ^4 and `jest-expo`. Property-based tests are implemented with `fast-check` (not hand-rolled), each property realized as a single `fc.assert(fc.property(...))` test configured for at least 100 runs.
