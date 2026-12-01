# Design Document: Phase 4 Scenario Testing
## Overview
Phase 4 adds a guided scenario-testing flow to QAvolution (app root `c:\Project_Hackathon_Kiro\QAvolution`). From the Dashboard the tester creates a Project for the active product in one of two modes: "Buat manual" (title and product only) or "Generate via AI" (title, product, a required FRD and an optional TRD). In both modes the tester writes the test cases by hand (Jira key (optional), Function, Nama test case, Data test, Test step, Expected result), because no AI endpoint exists yet; an AI-mode project shows its FRD/TRD as read-only reference and a disabled "Generate" action. The tester reviews and approves the project, is taken to the target app with `openProductApp`, records a Pass/Fail/Blocked result and photo/video evidence per test case, then checks a "Konfirmasi Hasil" summary. "Hasil sesuai & kirim ke Confluence" persists the run as confirmed, marks the project Completed and immediately publishes one Confluence page with one two-column table per test case and the evidence as attachments, titled "SC - <project title>" under the folder link the tester pasted on the confirmation screen, using the BRIAM session from login. History shows each run under "Hasil Scenario" with a Confluence badge and an open or resend action.
The design keeps the existing conventions found in the code:
- State-based navigation. `MainTabNavigator.tsx` switches tabs with `useState<MainTab>`; there is no React Navigation. The scenario flow is one more piece of local state.
- One `AppState` of flat arrays with string ids and foreign keys (`requirements`, `testCases`, `evidence`, `activities`). Phase 4 adds three more flat arrays.
- Pure state changes in `src/store/*.ts` (return a new `AppState`, return the input state when nothing changes), applied through `StoreProvider.dispatch`, persisted by `saveState` in `src/services/workspaceStorage.ts` as one JSON blob under one AsyncStorage key.
- Persistence validates the stored shape and reseeds on failure (`loadState`). This design adds a `STATE_VERSION` bump with a migration in front of that validation.
- Network services take an injectable `FetchLike` and never throw, as `src/services/profile.ts` does (`export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>`, `AbortController` timeout, token never logged).
- Ids from `nextId` in `src/utils/ids.ts`. Seed ids use `<PREFIX>-<PRODUCT>-<NNN>`, which `nextId` can never produce.
- Indonesian UI text, colors from `src/constants/theme.ts` (not modified).
### Verified facts about the current code and environment
| Item | Finding |
|---|---|
| `STATE_VERSION` | `1`, declared in `src/store/seed.ts`, re-exported by `src/services/workspaceStorage.ts`. |
| Storage key | `qavolution.phase3.state` (`STORAGE_KEY`). Kept as is so existing data is migrated in place. |
| Expo / RN | `expo ^58.1.0` (installed 58.1.0), `react-native 0.88.1`, `react 19.3.0`, `typescript ~6.0.3`. |
| Jest | Configured in `package.json`: preset `jest-expo`, `testMatch: **/src/**/__tests__/**/*.test.ts`, `setupFiles: ./jest.setup.ts` (mocks only AsyncStorage). `fast-check ^4.11.0` is a devDependency. `tsconfig.json` extends `expo/tsconfig.base`, `strict: true`, `types: [jest, node]`. |
| `expo-secure-store` | Already a dependency, `~58.0.3`. Used only by `src/utils/tokenStorage.ts` (key `qavolution.session`). |
| `tokenStorage.ts` | Exports `saveSession`, `loadSession`, `clearSession`; hashed by `src/__tests__/preservation.test.ts`. Not modified. |
| Logout | `RootNavigator.logout` calls `logoutBriam(token)` then `clearSession()`, which deletes only `qavolution.session`. A Confluence key is therefore kept across logout without changing `RootNavigator`. |
| `Session` | `src/types/session.ts`: `{ personalNumber, tokenId, loginAt }`. No display name. |
| Display name | `fetchDisplayName(tokenId)` in `src/services/profile.ts` returns the BRIAM display name or `null`; 10 s timeout; never throws. |
| BRIAM cookie | The live `/json/serverinfo/*` probe confirmed `cookieName` `iPlanetDirectoryPro`. `briam.ts` is not changed. |
| `ProductApp` | Defined in `src/types/product.ts` (`id`, `name`, `androidPackage`, `iosScheme`, `playStoreUrl`, `appStoreUrl`), re-exported by `config.ts`. `bugCondition.test.ts` and `seed.test.ts` read `PRODUCT_APPS` by `name`, `androidPackage` and `id` only, and Phase 4 adds no field to it. |
| `config.ts` | Holds `BRIAM_*`, `USE_MOCK_BRIAM = false`, `MOCK_CREDENTIALS`, `PRODUCT_APPS`, `OFFICE_HOLIDAYS`, `SPRINT_WORKING_DAYS`. No Confluence setting exists. |
| `ProfileScreen` | Props `{ session, onLogout }`; one `ScrollView` with one identity card. |
| `HistoryScreen` | No props; reads `useStore()`; has `productName` and `formatTimestamp` helpers. `MainTabNavigator` renders `<HistoryScreen />` and `<ProfileScreen session={session} onLogout={onLogout} />`. |
| `StoreProvider` | `EMPTY_STATE` with the four Phase 3 arrays; wrappers read `stateRef.current`, use `takeSeed()`, advance `counterRef`, `commit`. |
| `expo-file-system` | **Not a direct dependency and not at `node_modules/expo-file-system`.** Version `58.0.15` exists only nested at `node_modules/expo/node_modules/expo-file-system`. It must be added to `package.json`. |
| `expo-image-picker` | Not installed anywhere. SDK 58 bundled version from `node_modules/expo/bundledNativeModules.json`: `~58.0.10`. |
| `expo-video` | Not installed anywhere. Bundled version: `~58.0.14`. |
| `expo-file-system` API shape | Since SDK 54 the default entry exports the object API (`File`, `Directory`, `Paths`). The old function API lives at `expo-file-system/legacy`. |
| `ActivityType` | Closed union of three strings, validated by `ACTIVITY_TYPES` in `workspaceStorage.ts` and used as `Record<ActivityType, ...>` in `DashboardScreen.tsx` and `HistoryScreen.tsx`. |
**File-system API decision:** the design uses the **legacy entry `expo-file-system/legacy`** (`documentDirectory`, `makeDirectoryAsync`, `copyAsync`, `deleteAsync`, `getInfoAsync`). Only one adapter file imports it, so moving to `File`/`Directory`/`Paths` later changes one file.
### Confluence API facts this design relies on
These come from the public Atlassian REST API v1 documentation and the user's template screenshot. None of them has been checked against BRI's Confluence, whose base URL and sign-in method are unknown (Open Question 1).
- Create page: `POST {base}/rest/api/content` with JSON `{ type: 'page', title, space: { key }, ancestors: [{ id }], body: { storage: { value, representation: 'storage' } } }`. The response holds `id` and `_links.base` plus `_links.webui`. A duplicate title in the space returns HTTP 400 with a message containing "already exists".
- Read a page: `GET {base}/rest/api/content/{id}?expand=space` returns `space.key`. Find by title: `GET {base}/rest/api/content?spaceKey=<key>&title=<title>&type=page&expand=space` returns `{ results: [...] }`, empty when no page has that title.
- Upload attachment: `POST {base}/rest/api/content/{id}/child/attachment`, multipart field `file`, header `X-Atlassian-Token: no-check`.
- Current user: `GET {base}/rest/api/user/current`. On some installations an unauthenticated call returns HTTP 200 with `type: 'anonymous'`, or redirects to an HTML login page, instead of 401. The client treats both as a rejected credential.
- Auth: the BRIAM session is sent as `Cookie: iPlanetDirectoryPro=<tokenId>` (cookie name confirmed by the live `/json/serverinfo/*` probe). Data Center 7.9+ also accepts a Personal Access Token as `Authorization: Bearer <PAT>`, used as the fallback.
- Storage format is XHTML. Macros used: `<ac:structured-macro ac:name="jira">` with parameter `key`; `<ac:structured-macro ac:name="expand">` with parameter `title` and an `<ac:rich-text-body>`; images as `<ac:image ac:height="250"><ri:attachment ri:filename="..."/></ac:image>`; links to attachments as `<ac:link><ri:attachment ri:filename="..."/></ac:link>`; strikethrough as `<s>`.
**Unverified (check with the manual device test, task 9):**
- Whether BRI Confluence accepts the `iPlanetDirectoryPro` cookie on `/rest/api/*`. It works only when Confluence is protected by the same OpenAM agent. If Confluence uses SAML through BRIAM, the cookie alone does not authenticate and the token fallback is needed.
- React Native `fetch` behavior: whether `credentials: 'omit'` plus a manual `Cookie` header is honored on iOS and Android (the native cookie jar may override a manual `Cookie` header on iOS); whether `redirect: 'manual'` is supported (React Native's `fetch` runs on XHR, which follows redirects, so the client also checks the HTML content type); and whether a native HTTP stack forwards the `Cookie` header on a redirect to another host. The allowlist limits the exposure to `*.bri.co.id`.
- The exact parameter names of the `jira` macro on BRI's instance (it needs an application link to Jira and may need a `server` parameter), the `expand` macro title text and the `ac:height` attribute rendering.
- Whether the title search matches case-insensitively and exactly on BRI's Confluence version, and whether the `display` URL form resolves to the page the tester meant when two pages share a title in different spaces (the space key is part of the query).
- Whether `<p><br/></p>` between tables keeps adjacent tables separate in the Confluence editor.
## Architecture
```mermaid
flowchart TD
  subgraph UI["UI (React, state-based navigation)"]
    MTN[MainTabNavigator<br/>flow state: null or step+projectId]
    DASH[DashboardScreen<br/>Buat Scenario Baru, Scenario Saya]
    FLOW[ScenarioFlow overlay]
    NEW[NewProjectScreen<br/>manual / AI mode]
    EDIT[ScenarioEditorScreen]
    REV[ScenarioReviewScreen]
    RUN[GuidedRunScreen]
    CONF[RunConfirmationScreen<br/>Konfirmasi Hasil]
    HIST[HistoryScreen<br/>Hasil Scenario + Confluence badge]
    PROF[ProfileScreen<br/>Integrasi Confluence card]
  end
  subgraph STORE["Store layer"]
    SP[StoreProvider<br/>dispatch + persist chain<br/>confirmRun, publishRun, retryPublish]
    SC[store/scenario.ts<br/>pure commands, builders, selectors]
    MUT[store/mutations.ts<br/>Phase 3, unchanged behavior]
  end
  subgraph SVC["Services and utils"]
    WS[workspaceStorage.ts<br/>validate, migrateState, load/save]
    ES[evidenceStorage.ts<br/>EvidenceFs port]
    MP[mediaPicker.ts<br/>PickerPort]
    OA[openApp.ts<br/>unchanged]
    AD[expoAdapters.ts]
    CP[confluencePublish.ts<br/>publishRun, retryPublish]
    CC[confluence.ts<br/>ConfluenceClient, injectable fetch]
    CB[utils/confluenceBody.ts<br/>pure storage-body builder]
    CR[utils/confluenceCredentials.ts<br/>SecureStore per PN]
    CU[utils/confluenceFolderUrl.ts<br/>parse + allowlist]
  end
  MTN --> DASH & FLOW & HIST & PROF
  FLOW --> NEW & EDIT & REV & RUN & CONF
  NEW & EDIT & REV & RUN & CONF --> SP
  HIST --> SP
  PROF --> CR & CC & CU
  SP --> SC & WS & CP & CR
  SC --> MUT
  SC --> CU
  CP --> CC & CB & CU & ES
  RUN --> ES & MP & OA
  HIST --> ES
  ES --> AD
  MP --> AD
  WS --> AS[(AsyncStorage JSON)]
  AD --> FS[(documentDirectory/evidence/)]
  CR --> SS[(SecureStore<br/>qavolution.confluence.token.PN)]
  CC --> CF[(Confluence REST v1<br/>over VPN)]
```
Layering rules:
1. `src/store/scenario.ts`, `src/types/scenario.ts`, `src/types/confluence.ts` and `src/utils/confluenceBody.ts`, `src/utils/confluenceFolderUrl.ts` import no React and no native module.
2. `evidenceStorage.ts`, `mediaPicker.ts`, `confluence.ts` and `confluencePublish.ts` take their native or network dependency as a parameter. Only `expoAdapters.ts` imports `expo-file-system/legacy` and `expo-image-picker`. Only `confluenceCredentials.ts` (besides the untouched `tokenStorage.ts`) imports `expo-secure-store`, and it also exports a factory that takes a store port.
3. The device calls Confluence directly, like BRIAM today, and only after the host passed the allowlist of `confluenceFolderUrl.ts`. The phone must reach the Confluence host (VPN). Because `confluencePublish.ts` depends only on the `ConfluenceClient` interface, a later backend proxy is a drop-in: a second `ConfluenceClient` implementation that calls the backend, with no change to the publish logic.
4. Screens call the store and services. They hold no business rules beyond what to display.
## Components and Interfaces
### Pure logic: `src/store/scenario.ts`
```ts
import type { IdSeed } from '../utils/ids';
import type { Validated } from './mutations';
export const SCENARIO_MESSAGES = {
  titleBlank: 'Judul project wajib diisi',
  productUnknown: 'Produk tidak ditemukan',
  modeMissing: 'Pilih cara membuat scenario',
  frdBlank: 'Dokumen FRD wajib diisi',
  functionBlank: 'Function wajib diisi',
  nameBlank: 'Nama test case wajib diisi',
  stepsBlank: 'Minimal satu test step wajib diisi',
  expectedBlank: 'Expected result wajib diisi',
  projectNotFound: 'Project tidak ditemukan',
  locked: 'Test case tidak dapat diubah setelah project disetujui',
  badTransition: 'Perubahan status tidak diizinkan',
  notApproved: 'Project belum disetujui',
  testCaseNotFound: 'Test case tidak ditemukan',
  jiraInvalid: 'Format Jira key tidak valid, contoh SQABRIMO26-7385',
} as const;
export type Out<T> = { state: AppState; result: Validated<T> };
createProject(state, input: ProjectInput, now: Date, seed: IdSeed): Out<Project>;
setProjectStatus(state, projectId: string, next: ProjectStatus): Out<Project>;
addScenarioTestCase(state, projectId, input: ScenarioTestCaseInput, seed: IdSeed): Out<ScenarioTestCase>;
updateScenarioTestCase(state, testCaseId, input: ScenarioTestCaseInput): Out<ScenarioTestCase>;
deleteScenarioTestCase(state, testCaseId): Out<null>;
validateReadyForApproval(state, projectId): { ok: true } | { ok: false; message: string };
countUnfinished(results: RunTestCaseResult[]): number;
buildProjectRun(project, testCases, results: RunTestCaseResult[], finishedAt: Date, confirmedAt: Date, tester: RunTester, runId: string): ProjectRun;
confirmProjectRun(state, projectId, results: RunTestCaseResult[], finishedAt: Date, confirmedAt: Date, tester: RunTester, folderUrl: string, seed: IdSeed): Out<ProjectRun>;
setRunConfluence(state, runId: string, confluence: ConfluenceState): AppState;
retagEvidenceDevice(results: RunTestCaseResult[], testCaseId: string, evidenceId: string, device: string, labels?: readonly string[]): RunTestCaseResult[];   // new array; the input array when the label is not in labels (default DEVICE_LABELS) or the item is not found
folderUrlPrefill(state, project: Project): string;     // project.confluenceFolderUrl ?? lastFolderUrlByProduct[project.productId] ?? ''
// selectors (pure, never mutate)
scenarioTestCasesForProject(state, projectId): ScenarioTestCase[];   // ascending by order
projectsForResume(state, productId): Project[];                        // Draft and Approved, newest first
projectRunsNewestFirst(state): ProjectRun[];
projectRunCounts(run: ProjectRun): { pass: number; fail: number; blocked: number; notRun: number; total: number };
```
Rules:
- `ProjectInput = { title: string; productId: string; mode: ProjectMode | null; frdText: string; trdText: string; confluenceFolderUrl: string }`. Validation order: title, product, mode, then FRD for `'ai'`, then the folder link when non-blank. `createProject` rejects a blank title (`titleBlank`, R1.8), a `productId` missing from `PRODUCT_APPS` (`productUnknown`, R1.5), a null mode (`modeMissing`, R1.7), in `'ai'` mode a blank FRD (`frdBlank`, R1.11) and a non-blank link that `parseConfluenceFolderUrl` rejects (the parser message, R1.16). Errors are returned as `errors: { title?, productId?, mode?, frdText?, confluenceFolderUrl? }`.
- On success it trims the title, sets `status: 'Draft'` and `createdAt: now.toISOString()` (R1.6, R1.13). A non-blank `confluenceFolderUrl` is trimmed and stored; a blank one is stored as `null` (R1.16). In `'manual'` mode it stores `frdText: null` and `trdText: null` whatever the input holds (R1.9). In `'ai'` mode it stores `frdText = frdText.trim()` and `trdText = trdText.trim() === '' ? null : trdText.trim()` (R1.12).
- `setProjectStatus` allows only `Draft→Approved` and `Approved→Completed` (R1.14). Any other pair, or an unknown project, returns the input state object unchanged with `ok: false`.
- Test-case commands require the project status `Draft` in either mode (R2.1, R2.10). Otherwise they return `locked` and the unchanged state.
- Validation order for a test case input: Jira key, Function, name, steps, expected result, returned as `errors: { jiraKey, functionName, name, steps, expectedResult }` (R2.4 to R2.7, R2.13). The Jira key is uppercased and trimmed first; a non-blank value must match `/^[A-Z][A-Z0-9_]+-\d+$/`, else `SCENARIO_MESSAGES.jiraInvalid`. On success the stored `jiraKey` is that value, and the property is omitted (not set to `undefined`) when it is blank (R2.14); `functionName`, `name`, `testData` and `expectedResult` are trimmed and each step is trimmed with blank steps dropped (R2.8).
- Order maintenance (R2.9): `add` sets `order = (number of the project's test cases) + 1`. `delete` removes the item, then renumbers the remaining test cases of that project to `1..N` by ascending previous order. `update` keeps `id`, `projectId` and `order`. Test cases of other projects are never touched.
- `validateReadyForApproval` fails with an Indonesian message when the title is blank or the project has no test case (R4.2), and re-checks every stored test case (non-blank Function, name, at least one step, expected result) so a hand-edited state cannot be approved.
- `buildProjectRun` is the only place that computes counts (R7.6, R7.9, R7.10). It sorts `testCases` by `order`, builds one `RunTestCaseResult` per test case (a missing entry in `results` becomes `{ result: null, evidence: [] }`, an entry for an unknown test case id is ignored), sets `total = testCases.length` and `pass`/`fail`/`blocked` as the number of entries with that result, `finishedAt`, `confirmedAt`, `testerPersonalNumber`, `testerDisplayName`, and `confluence: { status: 'not_sent' }`. `projectRunCounts` derives `notRun = total - pass - fail - blocked`.
- `confirmProjectRun` requires status `Approved` (`notApproved` otherwise) and a folder link that passes `parseConfluenceFolderUrl` (blank or invalid returns `errors.confluenceFolderUrl` with the parser message and the unchanged state, R7.12, R7.13). In one returned state it appends the `ProjectRun`, sets the project to `Completed` with `confluenceFolderUrl` set to the trimmed link, sets `lastFolderUrlByProduct[project.productId]` to the same link, and appends one `Activity` with `type: 'Evidence dicatat'`, `archived: false` and description `Scenario "<title>": <pass> Pass, <fail> Fail, <blocked> Blocked dari <total> test case` (R7.6, R7.14, R10.10). Reusing an existing `ActivityType` keeps `Activity`, `ACTIVITY_TYPES` and the `Record<ActivityType, ...>` maps unchanged; the description carries the meaning.
- `setRunConfluence` replaces the `confluence` object of one run and returns the input state for an unknown run id.
- Ids: prefixes `PRJ`, `STC`, `RUN`, `EVD`, `ACT`. Collision checking reuses `freshIds` from `mutations.ts`, which this design makes `export`ed (no behavior change), with a local `allIds(state)` that unions the Phase 3 ids plus project, scenario test case, run and run-evidence ids.
### Confluence folder link: `src/utils/confluenceFolderUrl.ts` (pure)
```ts
export type FolderLink = { baseUrl: string; pageId?: string; spaceKey?: string; titleHint?: string };
export type ParseResult = { ok: true; link: FolderLink } | { ok: false; message: string };
export const FOLDER_URL_MESSAGES = {
  blank: 'Link folder Confluence wajib diisi',
  notHttps: 'Link Confluence harus diawali https://',
  unrecognized: 'Link folder Confluence tidak dikenali',
  credentialsInUrl: 'Link Confluence tidak boleh berisi username atau password',
  hostNotAllowed: 'Link Confluence harus di domain BRI (*.bri.co.id)',
} as const;
export function isAllowedHost(host: string, suffixes: readonly string[]): boolean;   // host === suffix without leading dot, or host ends with the suffix incl. leading dot
export function parseConfluenceFolderUrl(url: string, allowedSuffixes?: readonly string[]): ParseResult;   // default CONFLUENCE_ALLOWED_HOST_SUFFIXES
```
- No `URL` global: React Native's `URL` is incomplete, so the parser uses string and regex steps that behave the same in Hermes and Jest.
- Steps: trim; blank gives `blank`; not starting with `https://` (case-insensitive) gives `notHttps`; authority is the text up to the first `/`, `?` or `#`; an `@` in it gives `credentialsInUrl`; the host is the authority without `:port`, lower-cased; a host that is an IPv4 literal or starts with `[` (IPv6) is allowed only when it equals an allowlist entry exactly; any other host must pass `isAllowedHost`, else `hostNotAllowed` (R13.8, R13.9). The allowlist check runs before the path is looked at, so a bad host never reveals a path error.
- Forms, matched on the path (query and fragment cut off first): `^(.*)/pages/viewpage\.action$` with `pageId=\d+` in the query; `^(.*)/spaces/([^/]+)/pages/(\d+)(?:/([^/]*))?/?$`; `^(.*)/display/([^/]+)/([^/]+)/?$`. Group 1 is the context path (`''`, `/confluence`, `/wiki`). `baseUrl = 'https://' + authority + context` with no trailing `/`. Anything else gives `unrecognized` (R13.3, R13.4).
- `spaces` returns `pageId`, `spaceKey` and the decoded `titleHint`; `viewpage.action` returns `pageId`; `display` returns `spaceKey` and `titleHint` only. `titleHint` is `decodeURIComponent` of the segment after replacing `+` with a space; a malformed escape gives `unrecognized`.
- The `display` form needs the lookup `GET {base}/rest/api/content?spaceKey=SPACE&title=<decoded Title>&type=page`, done by the orchestrator (step 4); the parser itself makes no request.
### Confluence credentials: `src/utils/confluenceCredentials.ts`
```ts
import * as SecureStore from 'expo-secure-store';
export interface SecureStoreLike {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}
export const CONFLUENCE_KEY_PREFIX = 'qavolution.confluence.token.';
export const CREDENTIAL_MESSAGES = {
  pnInvalid: 'Personal Number tidak valid untuk penyimpanan token',
  tokenBlank: 'Token Confluence wajib diisi',
  saveFailed: 'Token Confluence gagal disimpan',
} as const;
export function credentialKey(personalNumber: string): string | null; // null unless /^[A-Za-z0-9._-]+$/
export function createConfluenceCredentials(store: SecureStoreLike): {
  save(personalNumber: string, cred: { token: string }): Promise<{ ok: true } | { ok: false; message: string }>;
  load(personalNumber: string): Promise<ConfluenceCredential | null>;
  clear(personalNumber: string): Promise<void>;
};
export const confluenceCredentials = createConfluenceCredentials(SecureStore);
```
- This module holds only the optional fallback Personal Access Token. The BRIAM session is never stored here; it is read from the `Session` that the screens already hold.
- The key is `qavolution.confluence.token.<personalNumber>` (R8.9). `credentialKey` returns `null` for an empty PN or any character outside `A-Z a-z 0-9 . - _`, which are the characters SecureStore accepts in a key; `save`, `load` and `clear` then do nothing and `save` returns `pnInvalid` (R8.10).
- The value is `JSON.stringify({ token })`. `save` trims the token and rejects a blank one before touching the store (R8.15).
- `load` returns `null` for a missing key, unparsable JSON, a wrong shape or a thrown store error. `clear` swallows errors.
- Callers always pass `session.personalNumber` of the current session (R8.9). `RootNavigator.logout` is not changed, so logout keeps the token (R8.11).
- No function logs, and no message contains the token (R8.13).
### Confluence storage body: `src/utils/confluenceBody.ts` (pure)
```ts
export function stripInvalidXmlChars(s: string): string;   // drops chars not allowed in XML 1.0
export function escapeXml(s: string): string;              // & < > " '  ->  &amp; &lt; &gt; &quot; &apos;
export function unescapeXml(s: string): string;            // exact inverse of escapeXml
export function textToStorage(s: string): string;          // strip, escape, then \r\n|\r|\n -> <br/>
export function tcNumber(n: number): string;                // 'TC' + String(n).padStart(2, '0')  (TC01..TC99, TC100)
export function sanitizeDevice(device: string): string;     // keeps [A-Za-z0-9]; 'Device' when nothing is left
export function resultCell(result: RunResult | null): string;
export type AttachmentPlanItem = {
  testCaseNo: number; evidenceId: string; uri: string; device: string;
  kind: 'image' | 'video'; filename: string; contentType: string;
};
export function attachmentPlan(run: ProjectRun): AttachmentPlanItem[];
export function formatPageDate(iso: string): string;        // 'dd MMM yyyy HH:mm', Indonesian months, local time
export function pageTitle(projectTitle: string): string;                                // 'SC - <title>'
export function datedPageTitle(projectTitle: string, confirmedAt: string): string;     // 'SC - <title> (<dd MMM yyyy HH:mm>)'
export type BodyInput = { run: ProjectRun; testCases: ScenarioTestCase[]; deviceLabels: readonly string[] };
export function buildConfluenceStorageBody(input: BodyInput): string;
```
- `resultCell` (R9.8): `Pass` gives `PASS | <s>FAILED</s>`; `Fail` gives `<s>PASS</s> | FAILED`; `Blocked` gives `<s>PASS</s> | <s>FAILED</s> — BLOCKED`; `null` gives `<s>PASS</s> | <s>FAILED</s> — NOT RUN`. The last two are an assumption (requirements, Open Question 3). The template's italic "*) coret salah satu..." line is not rendered, because the app does the striking.
- `formatPageDate` uses a fixed month table `Jan Feb Mar Apr Mei Jun Jul Agu Sep Okt Nov Des` and `Date` local getters, with two-digit day, hour and minute. It does not use `Intl`, so the output is the same in Hermes and in Jest. `pageTitle` returns `'SC - ' + projectTitle.trim()` and `datedPageTitle` appends ` (${formatPageDate(confirmedAt)})`. The title is plain JSON text, so it is not XML-escaped.
- `attachmentPlan(run)` walks `run.results` in order; test case number `i + 1`, evidence position `k` from 1 within that test case. `filename = tcNumber(i + 1) + '_' + sanitizeDevice(device) + '_' + k + '.' + ext`. Because `k` counts per test case, two labels that sanitize to the same text still give different names. `ext` is the lowercase extension of the evidence uri when it is 1 to 5 alphanumeric characters, otherwise `jpg` for images and `mp4` for videos. `contentType` maps `jpg|jpeg` to `image/jpeg`, `png` to `image/png`, `heic` to `image/heic`, `mp4` to `video/mp4`, `mov` to `video/quicktime`, otherwise `image/jpeg` or `video/mp4` by kind (R9.11).
- `buildConfluenceStorageBody` output, with every user text passed through `textToStorage` (R9.10). It begins with the two template paragraphs, then one table per result in `run.results` order, with a `<p><br/></p>` between tables so Confluence keeps them separate (an assumption about editor rendering, checked on the device):
```xml
<p><strong>TEST SCENARIO DETAIL &amp; SCREEN CAPTURE</strong></p>
<p><em>--copy begin--</em></p>
<table><tbody>
<tr><td><strong>No. Test Case</strong></td><td>TC01 : <ac:structured-macro ac:name="jira"><ac:parameter ac:name="key">SQABRIMO26-7385</ac:parameter></ac:structured-macro> - Login dengan PIN benar</td></tr>
<tr><td><strong>Function</strong></td><td>Login</td></tr>
<tr><td><strong>Scenario</strong></td><td>Login dengan PIN benar</td></tr>
<tr><td><strong>Input Data</strong></td><td><ul><li>PN 123</li><li>PIN 111111</li></ul></td></tr>
<tr><td><strong>Steps</strong></td><td><ol><li>Buka BRImo</li><li>Masukkan PIN</li></ol></td></tr>
<tr><td><strong>Expected Result</strong></td><td>Masuk ke beranda</td></tr>
<tr><td><strong>Result</strong></td><td>PASS | <s>FAILED</s></td></tr>
<tr><td><strong>Screen Capture (Huawei)</strong></td><td><ac:structured-macro ac:name="expand"><ac:parameter ac:name="title">Click here to expand...</ac:parameter><ac:rich-text-body><p><ac:image ac:height="250"><ri:attachment ri:filename="TC01_Huawei_1.jpg"/></ac:image></p></ac:rich-text-body></ac:structured-macro></td></tr>
<tr><td><strong>Screen Capture (Fold)</strong></td><td><ac:structured-macro ac:name="expand"><ac:parameter ac:name="title">Click here to expand...</ac:parameter><ac:rich-text-body><p>-</p></ac:rich-text-body></ac:structured-macro></td></tr>
<tr><td><strong>Screen Capture (iOS)</strong></td><td><ac:structured-macro ac:name="expand"><ac:parameter ac:name="title">Click here to expand...</ac:parameter><ac:rich-text-body><p><ac:link><ri:attachment ri:filename="TC01_iOS_2.mp4"/></ac:link></p></ac:rich-text-body></ac:structured-macro></td></tr>
</tbody></table>
<p><br/></p>
```
  The "No. Test Case" value is `tcNumber(i + 1) + ' : ' + <jira macro> + ' - ' + name` when the test case has a `jiraKey`, otherwise `tcNumber(i + 1) + ' - ' + name` (R9.6). The label cells are `<td><strong>`, so the label column is bold without table headers; the row labels come from one fixed constant list followed by `Screen Capture (<label>)` per `deviceLabels` entry, so every table has exactly `7 + deviceLabels.length` rows in the same order (R9.5). Test case content is looked up in `testCases` by `scenarioTestCaseId`; this is stable because test cases are locked after approval (R2.10). A missing test case renders the fixed text "(test case tidak ditemukan)" in its content rows and no Jira macro. An empty Input Data shows `-`; otherwise Input Data is a `<ul>` with one `<li>` per non-blank line (R9.7). Steps become `<ol><li>...</li></ol>`.
  Evidence goes into the expand body of the row for its `device`, in evidence order, each item in its own `<p>`: `<ac:image ac:height="250"><ri:attachment ri:filename="..."/></ac:image>` for an image and `<ac:link><ri:attachment ri:filename="..."/></ac:link>` for a video; a device row with no evidence has `<p>-</p>` (R9.9). Filenames come from `attachmentPlan`, so every attachment is referenced exactly once (R9.24). Shortcut: an evidence item whose `device` is no longer in `deviceLabels` (the labels changed after it was stored) is placed in the first device row with a caption `<p>(<device>)</p>` so it is still referenced once; upgrade by storing the label list on the run if labels become editable.
- Only the five XML predefined entities are emitted; no HTML named entity such as `&nbsp;` is used, so the body is well-formed XML. The `&amp;` in the first paragraph is the escaped `&` of "TEST SCENARIO DETAIL & SCREEN CAPTURE".
### Confluence client: `src/services/confluence.ts`
```ts
export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;   // same shape as profile.ts
export type ConfluenceConfig = { allowedHostSuffixes: readonly string[] };
export type ConfluenceError =
  | { kind: 'host_not_allowed' }
  | { kind: 'sso_rejected' }                                          // 401/403/anonymous/redirect/HTML while using the BRIAM session
  | { kind: 'http'; status: number; duplicateTitle: boolean }        // includes 401 while using a token
  | { kind: 'network' }
  | { kind: 'timeout' }
  | { kind: 'bad_response' };
export type ClientResult<T> = { ok: true; value: T } | { ok: false; error: ConfluenceError; message: string };
export type PageRef = { id: string; spaceKey: string };
export interface ConfluenceClient {
  testConnection(baseUrl: string, auth: ConfluenceAuth): Promise<ClientResult<{ displayName: string | null }>>;
  getPage(baseUrl: string, auth: ConfluenceAuth, pageId: string): Promise<ClientResult<PageRef>>;                                   // GET /rest/api/content/{id}?expand=space
  findPageByTitle(baseUrl: string, auth: ConfluenceAuth, spaceKey: string, title: string): Promise<ClientResult<PageRef | null>>;  // GET /rest/api/content?spaceKey=&title=&type=page&expand=space
  createPage(baseUrl: string, auth: ConfluenceAuth, page: { spaceKey: string; parentPageId: string; title: string; storageBody: string }):
    Promise<ClientResult<{ id: string; url: string }>>;
  uploadAttachment(baseUrl: string, auth: ConfluenceAuth, pageId: string, file: { uri: string; filename: string; contentType: string; kind: 'image' | 'video' }):
    Promise<ClientResult<null>>;
}
export const CONFLUENCE_MESSAGES = {
  ssoRejected: 'SSO BRIAM tidak diterima Confluence',
  tokenInvalid: 'Token Confluence tidak valid atau kedaluwarsa',
  forbidden: 'Tidak punya izin menulis di space Confluence ini',
  notFound: 'Space atau parent page tidak ditemukan',
  network: 'Tidak dapat terhubung ke Confluence. Periksa koneksi/VPN',
  duplicateTitle: 'Judul halaman sudah dipakai di space Confluence ini',
  badResponse: 'Respons Confluence tidak dikenali',
  hostNotAllowed: 'Link Confluence harus di domain BRI (*.bri.co.id)',
  connectedAs: (name: string | null) => (name ? `Terhubung sebagai ${name}` : 'Terhubung ke Confluence'),
} as const;
export const CONFLUENCE_TIMEOUTS = { requestMs: 20_000, videoUploadMs: 120_000 } as const;
export function isSafeTokenId(tokenId: string): boolean;                // /^[^\s;,\x00-\x1f\x7f]+$/ so no header injection
export function authHeaders(auth: ConfluenceAuth): Record<string, string>;   // sso -> { Cookie }, pat -> { Authorization }, never both
export function mapConfluenceError(e: ConfluenceError, auth: ConfluenceAuth['kind']): string;
export function createConfluenceClient(config: ConfluenceConfig, fetchImpl?: FetchLike, timeouts?: typeof CONFLUENCE_TIMEOUTS): ConfluenceClient;
export const confluenceClient: ConfluenceClient;   // bound to CONFLUENCE_ALLOWED_HOST_SUFFIXES and global fetch
```
- `authHeaders`: `{ kind: 'sso', tokenId }` gives `{ Cookie: 'iPlanetDirectoryPro=' + tokenId }`; `{ kind: 'pat', token }` gives `{ Authorization: 'Bearer ' + token }` (R8.2, R8.8). A `tokenId` that fails `isSafeTokenId` returns `sso_rejected` before any request.
- Every method first checks the `baseUrl` host against `config.allowedHostSuffixes` (the same `isAllowedHost` as the parser) and returns `host_not_allowed` without calling `fetch` otherwise (R13.10). The base is `baseUrl` without a trailing `/`.
- Every request uses `init = { method, headers, credentials: 'omit', redirect: 'manual', signal }` plus `Accept: application/json`, so the native cookie jar adds nothing and no redirect is followed with the credential (R8.2, R8.7). Write requests also carry `X-Atlassian-Token: no-check` (R8.12). Each request has its own `AbortController` with `requestMs`, except `uploadAttachment` with `kind: 'video'`, which uses `videoUploadMs` (R9.20). An abort becomes `timeout`; a rejected `fetch` becomes `network`.
- Response classification, applied to every call. A redirect (HTTP 3xx, `type === 'opaqueredirect'` or status 0) or a response whose `Content-Type` contains `text/html` is treated as the SSO login page: with `auth.kind === 'sso'` it returns `sso_rejected`, with a token it returns `bad_response`. With `auth.kind === 'sso'`, HTTP 401 on any call and HTTP 403 on `testConnection` return `sso_rejected` (R8.6); a 403 on another call is a normal `http` 403 (no permission). HTTP 401 with a token returns `http` with status 401.
- `testConnection`: `GET {base}/rest/api/user/current`. HTTP 200 JSON with `type !== 'anonymous'` returns `displayName` (string or null); `type === 'anonymous'` is `sso_rejected` for the session and `http` 401 for a token (R8.5, R8.6).
- `getPage`: `GET {base}/rest/api/content/{pageId}?expand=space` returns `{ id, spaceKey: space.key }` (R13.6). `findPageByTitle`: `GET {base}/rest/api/content?spaceKey=<key>&title=<title>&type=page&expand=space` (both values `encodeURIComponent`-encoded) returns the first result as a `PageRef` or `null` when `results` is empty (R9.3, R13.5).
- `createPage`: `POST {base}/rest/api/content` with `Content-Type: application/json` and the JSON body of the API facts section, always with `ancestors: [{ id: parentPageId }]` (R9.1). HTTP 200 or 201 with a string `id` returns `{ id, url }` where `url = _links.base + _links.webui`, or `{base}/pages/viewpage.action?pageId={id}` when either link is missing (R9.13). HTTP 400 whose body text matches `/already exists/i` sets `duplicateTitle: true` (R9.3).
- `uploadAttachment`: `POST {base}/rest/api/content/{pageId}/child/attachment` with `X-Atlassian-Token: no-check`, body `FormData` with `form.append('file', { uri, name: filename, type: contentType } as unknown as Blob)`, the React Native file-part shape (R9.12). It does not set `Content-Type`, so the runtime writes the multipart boundary. HTTP 200 is success.
- `mapConfluenceError` (R9.19): `host_not_allowed` gives `hostNotAllowed`; `sso_rejected` gives `ssoRejected`; HTTP 401 gives `tokenInvalid` (with a token) or `ssoRejected` (with the session); 403 gives `forbidden`; 404 gives `notFound`; 400 with `duplicateTitle` gives `duplicateTitle`; other HTTP gives `Confluence menolak permintaan (HTTP <status>)`; `network` and `timeout` give `network`; `bad_response` gives `badResponse`. Messages are built only from these constants and the status number, never from `fetch` error text, response text, headers, a URL or a credential (R8.13). The module has no `console` call.
- Never throws: every path returns a `ClientResult`.
### Publish orchestrator: `src/services/confluencePublish.ts`
```ts
export type PublishDeps = {
  client: ConfluenceClient;
  allowedHostSuffixes: readonly string[];                // CONFLUENCE_ALLOWED_HOST_SUFFIXES
  deviceLabels: readonly string[];                       // DEVICE_LABELS
  session: { tokenId: string } | null;                   // the BRIAM session of the current login
  loadToken(): Promise<ConfluenceCredential | null>;     // optional Personal Access Token of the current PN
  fileExists(uri: string): Promise<boolean>;
  save(next: ConfluenceState): void;                     // persists an intermediate state
  now(): Date;
};
export type PublishInput = { run: ProjectRun; testCases: ScenarioTestCase[]; projectTitle: string; folderUrl: string | null };
export type PublishOutcome = { confluence: ConfluenceState; message: string };
export type AuthResult =
  | { ok: true; auth: ConfluenceAuth; displayName: string | null }
  | { ok: false; reason: 'sso_rejected' | 'error'; message: string };
export const PUBLISH_MESSAGES = {
  ssoRejectedHint: 'SSO BRIAM tidak diterima Confluence. Atur token cadangan di menu Profil.',
  folderMissing: 'Link folder Confluence belum diisi',
  folderNotFound: 'Space atau parent page tidak ditemukan',
  sent: 'Hasil terkirim ke Confluence',
  partial: 'Halaman dibuat, tetapi sebagian evidence gagal diunggah',
  alreadySent: 'Hasil sudah terkirim ke Confluence',
  fileMissing: 'Evidence tidak ditemukan',
} as const;
export function resolveAuth(client: ConfluenceClient, baseUrl: string, session: { tokenId: string } | null, loadToken: PublishDeps['loadToken']): Promise<AuthResult>;
export function publishRun(input: PublishInput, deps: PublishDeps): Promise<PublishOutcome>;
export function retryPublish(input: PublishInput, deps: PublishDeps): Promise<PublishOutcome>;
```
`resolveAuth` is exported because the Profile card uses it for "Tes koneksi". It runs `GET {base}/rest/api/user/current` (`client.testConnection`) first with `{ kind: 'sso', tokenId }` when a session is present (R8.5). On success it returns that auth. When the client reports `sso_rejected` (or there is no session), it loads the optional token; with a token it repeats the check with `{ kind: 'pat', token }` and returns that auth on success or the mapped message on failure (R8.8). With no token it returns `{ ok: false, reason: 'sso_rejected' }` (R8.6). A network error or timeout on the SSO check returns `reason: 'error'` without trying the token, because the token would fail the same way. It never sends both credentials in one request.
`publishRun` steps:
1. If the run already has `confluence.pageId`, delegate to `retryPublish` so a page is never created twice (R9.17).
2. Parse `input.folderUrl` with `parseConfluenceFolderUrl(folderUrl, deps.allowedHostSuffixes)`. A blank or invalid link returns `{ status: 'not_sent', lastError: <parser message> }` without any client call (R13.7 to R13.9, R13.14).
3. `resolveAuth`. `sso_rejected` returns `{ status: 'not_sent', lastError: 'SSO BRIAM tidak diterima Confluence' }` with the message `PUBLISH_MESSAGES.ssoRejectedHint` (R7.8, R8.6). `error` returns `'failed'` with the message.
4. Resolve the folder page (R13.5, R13.6): when the link has no `pageId` (the `display` form), call `client.findPageByTitle(base, auth, spaceKey, titleHint)`; none found returns `'failed'` with `folderNotFound`. Then `client.getPage(base, auth, pageId)` (`GET /rest/api/content/{id}?expand=space`) to obtain `{ id, spaceKey }`; a failure returns `'failed'` with the mapped message.
5. Title (R9.2, R9.3): `title = pageTitle(projectTitle)` ("SC - <title>"). Look the title up with `client.findPageByTitle(base, auth, spaceKey, title)`. When a page exists, use `datedPageTitle(projectTitle, run.confirmedAt)`. A lookup that fails with a non-network error is ignored, because step 6 handles a duplicate anyway; a network error or timeout returns `'failed'`.
6. `createPage` with the title, `buildConfluenceStorageBody({ run, testCases, deviceLabels })`, the resolved `spaceKey` and `parentPageId`. On `duplicateTitle` and when the title was not yet dated, call `createPage` once more with the dated title. If creation still fails return `{ status: 'failed', lastError: message }` (R9.3, R9.16).
7. With the plan from `attachmentPlan(run)`: call `deps.save({ status: 'partial', pageId, pageUrl, failedAttachments: allFilenames })` when the plan is not empty, so the page id is persisted before any upload (R11.6). For an empty plan go straight to step 9.
8. Upload sequentially. An item whose `fileExists(uri)` is false fails without a request. A failed upload adds its filename to the failed list and its message to `lastError`.
9. Return `'sent'` with `pageId`, `pageUrl`, `publishedAt = now().toISOString()` and no `failedAttachments` when nothing failed (R9.14); otherwise `'partial'` with `pageId`, `pageUrl`, `failedAttachments` in plan order and `lastError` (R9.15).
`retryPublish`:
- `'sent'` returns the same state and `alreadySent`; no request.
- `'partial'` with a `pageId`: parses the folder link only for its `baseUrl`, runs `resolveAuth` as in step 3 (a rejected session keeps the state and returns the hint message), then uploads only the plan items whose filename is in `failedAttachments`, in plan order, and never calls `createPage` (R9.17). The result is `'sent'` when all of them succeed, otherwise `'partial'` with the still-failing subset.
- `'failed'` or `'not_sent'` without a `pageId`: runs `publishRun` steps 2 to 9 (R9.18).
Both functions never throw; an unexpected exception becomes `'failed'` (no page yet) or `'partial'` (page exists) with the message `Tidak dapat terhubung ke Confluence. Periksa koneksi/VPN`. The orchestrator never logs, and no state or message it produces contains a credential (R8.13).
### Services
**`src/services/evidenceStorage.ts`** (no expo import)
```ts
export interface EvidenceFs {
  documentDirectory: string | null;                    // e.g. file:///.../files/
  makeDirectory(uri: string): Promise<void>;           // idempotent, intermediates
  copy(from: string, to: string): Promise<void>;
  delete(uri: string): Promise<void>;                  // idempotent
  exists(uri: string): Promise<boolean>;
}
export type CopyResult = { ok: true; uri: string } | { ok: false; message: string };
export function createEvidenceStorage(fs: EvidenceFs, idFor: () => string): {
  importMedia(sourceUri: string, type: 'image' | 'video'): Promise<CopyResult>;
  remove(uri: string): Promise<void>;                  // never throws
  exists(uri: string): Promise<boolean>;               // never throws, false on error
};
```
`importMedia` fails with `Penyimpanan perangkat tidak tersedia.` when `documentDirectory` is null. Otherwise it ensures `${documentDirectory}evidence/` exists and copies the source to `${documentDirectory}evidence/<id>.<ext>` (`jpg` for image, `mp4` for video; the extension is taken from the source uri when it has a short alphanumeric one). If any step throws it returns `{ ok: false, message: 'Gagal menyimpan evidence. Coba lagi.' }` and leaves no record for the caller to store (R6.10). `exists` and `remove` catch every error (R10.6).
**`src/services/mediaPicker.ts`** (no expo import)
```ts
export type PickSource = 'camera' | 'gallery';
export type PickResult =
  | { status: 'picked'; type: 'image' | 'video'; uri: string }
  | { status: 'cancelled' }
  | { status: 'denied'; message: string }
  | { status: 'error'; message: string };
export interface PickerPort {
  requestPermission(source: PickSource): Promise<boolean>;
  launch(source: PickSource): Promise<{ canceled: boolean; assets?: { uri: string; type?: string | null }[] }>;
}
export function pickMedia(port: PickerPort, source: PickSource): Promise<PickResult>;
```
`pickMedia` requests the permission first (R6.7). If denied it returns `{ status: 'denied', message: 'Izin kamera/galeri ditolak. Aktifkan di Pengaturan untuk melampirkan evidence.' }` (R6.8). If the picker reports `canceled` or returns no asset it returns `cancelled` (R6.9). The asset type maps `'video'` to `video`, everything else to `image`. A thrown error becomes `{ status: 'error', message: 'Gagal membuka kamera/galeri.' }`.
**`src/services/expoAdapters.ts`** (not unit tested) binds `EvidenceFs` to `expo-file-system/legacy` and `PickerPort` to `expo-image-picker` (`mediaTypes: ['images', 'videos']`, `quality: 0.7`). **`src/services/evidenceFiles.ts`** creates the one shared `createEvidenceStorage(expoEvidenceFs, idFor)` instance and exports `importMedia`, `removeEvidenceFile` and `evidenceExists` for the UI and the store.
### Dependencies and `app.json`
Add with `npx expo install expo-image-picker expo-video expo-file-system` from `QAvolution`. Expected resolved ranges for SDK 58: `expo-image-picker ~58.0.10`, `expo-video ~58.0.14`, `expo-file-system ~58.0.15`. `expo-secure-store ~58.0.3` is already installed.
`app.json` `plugins` gets:
```json
["expo-image-picker", {
  "cameraPermission": "QAvolution memerlukan akses kamera untuk mengambil foto/video evidence pengujian.",
  "photosPermission": "QAvolution memerlukan akses galeri untuk melampirkan foto/video evidence pengujian.",
  "microphonePermission": "QAvolution memerlukan akses mikrofon untuk merekam video evidence pengujian."
}]
```
These take effect only in a new native build. In Expo Go the picker still works with runtime permission prompts. `expo-video` needs no plugin for playback.
### Configuration: `src/constants/config.ts`
New exports only; every existing constant keeps its value (R12.5). There is no Confluence base URL and no per-product Confluence target in `config.ts` or `ProductApp`: the base URL, space and parent page come from the folder link the tester pastes.
```ts
// Perangkat untuk evidence (Fase 4). Harus berisi minimal satu label.
export const DEVICE_LABELS: readonly string[] = ['Huawei', 'Fold', 'iOS'];
// Hanya host ini yang boleh menerima sesi BRIAM. Cocok dengan host persis (tanpa titik awal) atau akhiran ber-titik.
export const CONFLUENCE_ALLOWED_HOST_SUFFIXES: readonly string[] = ['.bri.co.id'];
```
Shortcut: `DEVICE_LABELS` is one fixed list for all projects; upgrade to a per-project list if Open Question 2 says so.
### Store integration: `StoreProvider.tsx`
`StoreContextValue` gains thin wrappers in the style of `createTestCase`/`recordEvidence`. Synchronous ones read `stateRef.current`, take a seed from `takeSeed()`, call the pure command, advance `counterRef` by the ids consumed (project 1, test case 1, confirmed run 2) and `commit`. All return `{ ok: false, errors: { form: 'Data masih dimuat' } }` while loading.
```ts
createProject(input: ProjectInput): Validated<Project>;
approveProject(projectId: string): Validated<Project>;
addScenarioTestCase(projectId: string, input: ScenarioTestCaseInput): Validated<ScenarioTestCase>;
updateScenarioTestCase(testCaseId: string, input: ScenarioTestCaseInput): Validated<ScenarioTestCase>;
deleteScenarioTestCase(testCaseId: string): Validated<null>;
confirmRun(projectId: string, results: RunTestCaseResult[], finishedAt: Date, tester: RunTester, folderUrl: string): Validated<ProjectRun>;
publishRun(runId: string, session: Session): Promise<PublishOutcome>;
retryPublish(runId: string, session: Session): Promise<PublishOutcome>;
```
- `confirmRun` calls `confirmProjectRun` with `confirmedAt = new Date()` and the folder link (R7.6, R7.14); an invalid link returns `errors.confluenceFolderUrl` and persists nothing (R7.13).
- `publishRun` and `retryPublish` look up the run, its project (title and `confluenceFolderUrl`) and test cases from `stateRef.current`, build `PublishDeps` (`client: confluenceClient`, `allowedHostSuffixes: CONFLUENCE_ALLOWED_HOST_SUFFIXES`, `deviceLabels: DEVICE_LABELS`, `session: { tokenId: session.tokenId }`, `loadToken: () => confluenceCredentials.load(session.personalNumber)`, `fileExists: evidenceExists`, `save: (c) => commit(setRunConfluence(stateRef.current, runId, c))`, `now: () => new Date()`), call the orchestrator, then commit the final `confluence` state the same way. The `Session` comes from the caller (the screens receive it as a prop), so the store never reads SecureStore for the BRIAM session.
- An in-flight `Set<string>` ref of run ids makes a second call for the same run while one is running return the current state with the message "Sedang mengirim ke Confluence" instead of starting a parallel publish, so a double tap cannot create two pages.
- Publishing lives in the provider, so it keeps running when the tester leaves the confirmation screen or switches tabs.
`EMPTY_STATE` gets `projects: [], scenarioTestCases: [], projectRuns: [], lastFolderUrlByProduct: {}`.
### UI
All text is Indonesian and styled with `colors` from `theme.ts`, using the `StyleSheet.create` pattern of `DashboardScreen`.
**Where the flow mounts and how it closes.** `MainTabContent` in `MainTabNavigator.tsx` gets `const [flow, setFlow] = useState<ScenarioFlowState | null>(null)` with `ScenarioFlowState = { step: 'new' | 'editor' | 'review' | 'run' | 'confirm'; projectId: string | null }`. When `flow` is not null it renders `<ScenarioFlow flow={flow} session={session} onChange={setFlow} onClose={() => setFlow(null)} />` in place of `renderTab()` and hides `MainTabBar`. `onClose` shows the Dashboard tab again. The Android back button is handled with `BackHandler` inside `ScenarioFlow`: `confirm` goes to `run` (same as "Ubah hasil") until the run is confirmed, `run` closes, `review` goes to `editor` while Draft, `editor` and `new` close. `MainTabNavigator` also passes `session={session}` to `HistoryScreen` (a new optional prop).
`DashboardScreen` gets two optional props, `onStartScenario(productId)` and `onResumeScenario(projectId, step)`. It renders:
- A "Buat Scenario Baru" button. With an active product it calls `onStartScenario(activeProduct.id)` (R1.2). Without one it shows "Pilih produk terlebih dahulu" in the existing error-box style and creates nothing (R1.3). Selecting a product in the picker while that message is shown sets it active and calls `onStartScenario` (R1.4), tracked by a `pendingStart` boolean.
- A "Scenario Saya" list (only when `projectsForResume` is not empty). Draft opens `editor`, Approved opens `run`. This list is the one addition beyond the literal requirements, so a Draft project stays reachable after a restart.
**Screens** (new folder `src/screens/scenario/`):
| Screen | Contents |
|---|---|
| `ScenarioFlow.tsx` | Switches on `flow.step`, owns the in-memory run draft, the `finishedAt` captured at "Selesai", and the `BackHandler`. When it enters `confirm` it starts `fetchDisplayName(session.tokenId)` once; the result (or `null` if not yet resolved) becomes `tester.displayName`. |
| `NewProjectScreen` | Product shown read-only, title input, a two-option mode choice "Buat manual" / "Generate via AI". In AI mode it also shows a multiline "FRD" input, a multiline "TRD (opsional)" input and the disabled "Generate" action with its note. Both modes show an optional "Link folder Confluence" input. "Simpan" (labelled "Simpan sebagai Draft" in AI mode) calls `createProject`; field errors show under the inputs; success goes to `editor`. |
| `ScenarioEditorScreen` | For AI-mode projects, a collapsible read-only "Dokumen sumber" block with the FRD and the TRD (when present) and the disabled "Generate" action with `accessibilityState={{ disabled: true }}`, the note "Fitur AI perlu konfigurasi (endpoint belum tersedia)" and `onPress` undefined (R3). Lists "Test case N" cards with edit and delete; a form with Jira key (opsional), Function, Nama test case (Scenario), Data test, a dynamic step list and Expected result in that order (R2.3). "Tinjau" goes to `review`. |
| `ScenarioReviewScreen` | Read-only title, product, mode and each "Test case N" with Function, name, test data, steps and expected result. "Setuju & lanjutkan automation" is disabled with the missing item stated. On press: `approveProject`, then `openProductApp(app)`; a failure message is passed to the run screen; then `step: 'run'` (R5.1 to R5.3). "Kembali ke edit" returns to `editor` while Draft (R4.4). |
| `GuidedRunScreen` | Per test case: Function, steps, expected result, `ResultChip` row (pressing the active chip clears it), a `DeviceChips` row to choose the device label before attaching, evidence list with `EvidenceThumb` (each showing its device label and an "Ubah perangkat" action that calls `retagEvidenceDevice`), "Kamera" and "Galeri", remove and replace. Header actions "Buka aplikasi lagi" and "Selesai". |
| `RunConfirmationScreen` | Title "Konfirmasi Hasil". Read-only "Test case 1..N" cards with Function, Scenario, Data test, numbered steps, Expected result, a read-only `ResultChip` (or "Belum ada hasil") and "Evidence: <n>", plus totals Passed / Failed / Blocked / Not run / Total computed with `countUnfinished` and the draft. A required "Link folder Confluence" input above the actions, prefilled with `folderUrlPrefill(state, project)` (the project link, else the last link of the product), with the parser message shown under it. Actions "Ubah hasil" (back to `run`, nothing persisted) and "Hasil sesuai & kirim ke Confluence" (disabled while the field is blank). |
**Run draft.** In-progress results and evidence live in `ScenarioFlow` state, `Record<scenarioTestCaseId, RunTestCaseResult>`, and reach the store only through `confirmRun`. Shortcut: a run abandoned by killing the app loses its draft results, and evidence files already copied stay on disk as orphans; upgrade path: persist the draft or sweep `evidence/` on start.
**Attach evidence** (`GuidedRunScreen`): the tester first picks a device chip (`DeviceChips`, from `DEVICE_LABELS`); with none chosen "Pilih perangkat terlebih dahulu" is shown and the picker is not opened (R6.12). Then `pickMedia(port, source)` → on `picked`, `importMedia(uri, type)` → on `ok`, append `{ id, testCaseId, type, uri: copiedUri, device, capturedAt }` to the draft. On `cancelled` nothing changes; on `denied`, `error` or copy failure an Indonesian message is shown and no item is stored. Replace = pick new, import, then remove the old item and its file. Remove = delete the draft item and `removeEvidenceFile(uri)` (R6.6). Evidence ids come from `nextId('EVD', seed)` with a counter in `ScenarioFlow`, checked against ids already in the draft and in `state.projectRuns`.
**"Selesai".** If `countUnfinished(results) > 0` it shows `Alert.alert` "Belum semua test case memiliki hasil. Selesai sekarang?" with "Batal" and "Selesai" (R7.1). When confirmed, or when none are unfinished, it records `finishedAt = new Date()` and sets `step: 'confirm'` without writing to the store (R7.2).
**"Hasil sesuai & kirim ke Confluence".** Disables both actions, validates the "Link folder Confluence" field with `parseConfluenceFolderUrl` (a blank field keeps the action disabled with "Link folder Confluence wajib diisi", an invalid link shows the parser message and stops, R7.12, R7.13), then calls `confirmRun(projectId, results, finishedAt, { personalNumber: session.personalNumber, displayName }, folderUrl)` (R7.6, R7.14). On `ok` it calls `publishRun(run.id, session)` at once (R7.7) and shows "Mengirim ke Confluence..." with an `ActivityIndicator`, then the outcome message (for example `PUBLISH_MESSAGES.ssoRejectedHint`, R7.8) and a "Tutup" button that calls `onClose()`. After `confirmRun` succeeded, "Ubah hasil" and back no longer return to the run; back closes the flow. If `confirmRun` fails, its message is shown and both actions are enabled again.
**Reusable components** (`src/components/`): `ResultChip.tsx` (Pass `#4ADE80`, Fail `colors.danger`, Blocked `#FBBF24`; `accessibilityRole="button"`, `accessibilityState.selected`; read-only variant), `EvidenceThumb.tsx` (image preview or video tile, takes an `exists(uri)` prop and shows "Evidence tidak ditemukan" when the file is missing or `Image.onError` fires; shows its device label, and an "Ubah perangkat" action while the run is not confirmed), `EvidenceViewer.tsx` (RN `Modal`: full-size `Image`, or `expo-video` `useVideoPlayer` + `VideoView` with a `Linking.openURL` fallback), `ConfluenceBadge.tsx` (label and color per status: "Terkirim" green, "Sebagian terkirim" yellow, "Gagal" `colors.danger`, "Belum dikirim" muted), `DeviceChips.tsx` (a row of selectable chips built from `DEVICE_LABELS`, used to choose the device when attaching and to re-tag evidence), `ConfluenceSettingsCard.tsx`.
**History.** `HistoryScreen` keeps its Aktif/Arsip segment, `FlatList` and archive/restore code. A `ListHeaderComponent` renders "Hasil Scenario" above the Activity cards: one collapsible card per run from `projectRunsNewestFirst(state)` with title, `productName`, `formatTimestamp(finishedAt)`, Pass/Fail/Blocked/total chips and a `ConfluenceBadge` with `lastError` below it when present (R10.7). Actions per status (R10.8, R10.9): `'sent'` "Buka di Confluence" → `Linking.openURL(pageUrl)`, on rejection "Tidak dapat membuka tautan Confluence"; `'partial'` and `'failed'` "Kirim ulang" → `retryPublish(run.id, session)`; `'not_sent'` "Kirim ke Confluence" → `publishRun(run.id, session)`. While a call runs the button shows a spinner and is disabled; the outcome message is shown on the card. Without a `session` prop these actions show "Sesi login tidak tersedia". Expanding lists "Test case N" with Function, name, result or "Belum ada hasil", and `EvidenceThumb` items; tapping one opens `EvidenceViewer`. An empty list shows "Belum ada hasil scenario". The section is not filtered by Aktif/Arsip.
**Profile "Integrasi Confluence" card** (`ConfluenceSettingsCard`, rendered by `ProfileScreen` below the identity card with `session={session}`; R8.14 to R8.17):
- Status line: "Belum diuji" until "Tes koneksi" runs, then "Terhubung via BRIAM" (SSO accepted), "SSO ditolak" (SSO rejected) or, when the SSO check failed and a stored token works, "Token cadangan tersimpan". When a token is stored (loaded with `confluenceCredentials.load(pn)` on mount) and no successful SSO test has happened, the line "Token cadangan tersimpan" is shown too.
- A "Link folder Confluence" input prefilled with the last link used for the active product (`lastFolderUrlByProduct`), not persisted by the card. "Tes koneksi" parses it with `parseConfluenceFolderUrl`; on an error it shows the parser message and makes no request. Otherwise it calls `resolveAuth` (SSO check, then the token if SSO is rejected) and shows "Terhubung sebagai <displayName>" or "SSO BRIAM tidak diterima Confluence" or the mapped message.
- A collapsible "Gunakan Personal Access Token (cadangan)" section, closed by default: a token input with `secureTextEntry`, `autoCapitalize="none"` and `autoCorrect={false}`, never pre-filled with the stored token and cleared after "Simpan", plus "Simpan" (`save(pn, { token })`, showing "Token Confluence tersimpan" or the returned message) and "Hapus" (`clear(pn)`, then "Token Confluence dihapus").
## Data Models
`src/types/confluence.ts` (new):
```ts
export type ConfluenceCredential = { token: string };          // optional Personal Access Token; SecureStore only, never in AppState
export type ConfluenceAuth =                                    // in memory only, never persisted or logged
  | { kind: 'sso'; tokenId: string }                            // BRIAM session, sent as Cookie: iPlanetDirectoryPro=<tokenId>
  | { kind: 'pat'; token: string };                             // sent as Authorization: Bearer <token>
export type ConfluenceStatus = 'not_sent' | 'sent' | 'partial' | 'failed';
export type ConfluenceState = {
  status: ConfluenceStatus;
  pageId?: string;
  pageUrl?: string;
  publishedAt?: string;            // ISO 8601, set when status becomes 'sent'
  failedAttachments?: string[];    // attachment filenames, only for 'partial'
  lastError?: string;              // Indonesian message, never contains a credential
};
```
`src/types/product.ts` is unchanged: `ProductApp` gets no Confluence target, because the base URL, space and parent page come from the folder link.
`src/types/scenario.ts` (new):
```ts
export type ProjectMode = 'manual' | 'ai';
export type ProjectStatus = 'Draft' | 'Approved' | 'Completed';
export type RunResult = 'Pass' | 'Fail' | 'Blocked';
export type Project = {
  id: string;
  title: string;
  productId: string;          // must exist in PRODUCT_APPS
  mode: ProjectMode;
  frdText: string | null;     // null for 'manual'; non-blank for 'ai'
  trdText: string | null;     // null for 'manual' and for a blank TRD
  confluenceFolderUrl: string | null;   // the folder (parent page) link, parsed and allowlisted when stored
  status: ProjectStatus;
  createdAt: string;          // ISO 8601
};
export type ScenarioTestCase = {
  id: string;
  projectId: string;
  jiraKey?: string;           // optional; uppercased, matches /^[A-Z][A-Z0-9_]+-\d+$/; omitted (never undefined) when blank
  functionName: string;       // "Function", non-blank
  name: string;               // "Nama test case" (Scenario)
  testData: string;           // may be empty
  steps: string[];            // at least one non-blank step
  expectedResult: string;
  order: number;              // contiguous 1..N per project
};
export type EvidenceItem = {
  id: string;
  testCaseId: string;         // ScenarioTestCase.id
  type: 'image' | 'video';
  uri: string;                // file in documentDirectory/evidence/
  device: string;             // a label of DEVICE_LABELS, chosen when attached, re-taggable before confirmation
  capturedAt: string;         // ISO 8601
};
export type RunTestCaseResult = { scenarioTestCaseId: string; result: RunResult | null; evidence: EvidenceItem[] };
export type RunTester = { personalNumber: string; displayName: string | null };
export type ProjectRun = {
  id: string;
  projectId: string;
  title: string;
  productId: string;
  finishedAt: string;         // ISO 8601, when "Selesai" was tapped
  confirmedAt: string;        // ISO 8601, when "Hasil sesuai" was tapped
  testerPersonalNumber: string;
  testerDisplayName: string | null;
  results: RunTestCaseResult[];   // ordered by test case order
  pass: number; fail: number; blocked: number; total: number;
  confluence: ConfluenceState;
};
export type ProjectInput = { title: string; productId: string; mode: ProjectMode | null; frdText: string; trdText: string; confluenceFolderUrl: string };
export type ScenarioTestCaseInput = { jiraKey: string; functionName: string; name: string; testData: string; steps: string[]; expectedResult: string };
```
Both new type files are re-exported from `src/types/index.ts`. `EvidenceItem` is deliberately different from Phase 3 `Evidence`, which stays unchanged, as do `TestCase` and `Activity`. `testerPersonalNumber` and `testerDisplayName` are stored on the run so a later resend from History renders the same Tester line; the credential used for a resend is always that of the current session.
`AppState` in `src/types/workspace.ts` gains `projects: Project[]`, `scenarioTestCases: ScenarioTestCase[]`, `projectRuns: ProjectRun[]` and `lastFolderUrlByProduct: Record<string, string>` (productId to the last folder link used for it; AsyncStorage only, never SecureStore). `workspace.ts` imports from `./scenario`; `scenario.ts` imports only `./confluence`. Evidence items live inside `ProjectRun.results[].evidence`, so a run is a self-contained snapshot.
### Persistence and migration (R11)
- `STATE_VERSION` in `seed.ts` changes from 1 to 2. `createSeedData` returns `projects: []`, `scenarioTestCases: []`, `projectRuns: []` and `lastFolderUrlByProduct: {}` (R11.9).
- `workspaceStorage.ts` adds type guards in the existing helper style (`isRecord`, `hasStrings`, `isOneOf`, `isArrayOf`) (R11.2):
  - `isProject`: string fields, `mode` in `['manual', 'ai']`, `status` in the three statuses, `confluenceFolderUrl` a string or `null`; for `'manual'` both `frdText` and `trdText` are `null`; for `'ai'` `frdText` is a non-blank string and `trdText` is a string or `null`. The stored link is not re-parsed here; it was parsed when it was saved (R11.10).
  - `isScenarioTestCase`: string `functionName`, `name`, `testData`, `expectedResult`; `steps` an array of strings; `order` a positive integer; `jiraKey` absent or a string matching `/^[A-Z][A-Z0-9_]+-\d+$/`.
  - `isEvidenceItem` (string `id`, `testCaseId`, `uri`, `capturedAt`; `type` in `image`/`video`; `device` a non-blank string), `isRunTestCaseResult` (`result` one of the three or `null`). `device` is not checked against the current `DEVICE_LABELS`, so a later change of the labels does not discard stored runs.
  - `isConfluenceState`: `status` in the four values; each optional field absent or of its type (`failedAttachments` an array of strings).
  - `isProjectRun`: string `finishedAt`, `confirmedAt`, `testerPersonalNumber`; `testerDisplayName` string or `null`; four non-negative integer counts; `results` well-formed; `confluence` passes `isConfluenceState`.
- The Phase 3 array checks move into an internal `hasPhase3Shape(value)`. `validateState` becomes: record, `version === STATE_VERSION`, `activeProductId` string or null, `hasPhase3Shape`, the three new arrays, and `lastFolderUrlByProduct` a record whose values are all strings.
- `migrateState(old: unknown): AppState | null`: a record with `version === 1` and `hasPhase3Shape(old)` becomes `{ ...old, version: 2, projects: [], scenarioTestCases: [], projectRuns: [], lastFolderUrlByProduct: {} }`; anything else is `null` (R11.3).
- `deserialize(raw)` parses, returns the value if `validateState` passes, otherwise tries `migrateState` and re-validates, otherwise `null`. `loadState` is unchanged, so `null` still means seed and overwrite (R11.4). The key stays `qavolution.phase3.state`.
- Media bytes and Confluence credentials are never in the JSON (R11.5). The page id is persisted through `deps.save` before uploads (R11.6).
- Optional `ConfluenceState` fields are omitted rather than set to `undefined`, so `JSON.stringify` round-trips them exactly.
## Correctness Properties
Each property is implemented as one fast-check test (`numRuns` at least 100) in the style of the existing `*.pN.test.ts` files. "Valid" means produced by an arbitrary that satisfies the type invariants. Requirement numbers refer to `requirements.md`.
### Property 1: Project round-trip per mode
For every valid `Project` of mode `'manual'` (with `frdText` and `trdText` null) and of mode `'ai'` (with a non-blank `frdText` and a `trdText` that is a string or null), each with `confluenceFolderUrl` a string or null, putting it in a valid `AppState` and applying `deserialize(serialize(state))` returns a deep-equal project.
**Validates: Requirements 1.6, 1.15, 11.1, 11.7**
### Property 2: Project validation per mode
For any input: a whitespace-only title returns `ok: false` with "Judul project wajib diisi" and the same state object; an unknown `productId` or a null mode creates nothing; in `'ai'` mode a whitespace-only FRD returns "Dokumen FRD wajib diisi" and creates nothing; a non-blank folder link that `parseConfluenceFolderUrl` rejects returns `errors.confluenceFolderUrl` with the parser message and creates nothing. Otherwise the stored project has `title === input.title.trim()` and `status === 'Draft'`, and `confluenceFolderUrl` equal to the trimmed link or `null` when it is blank; in `'manual'` mode `frdText === null` and `trdText === null` for any FRD/TRD input; in `'ai'` mode `frdText === input.frdText.trim()` and `trdText` is `input.trdText.trim()` or `null` when that is empty.
**Validates: Requirements 1.5, 1.7, 1.8, 1.9, 1.11, 1.12, 1.13, 1.16**
### Property 3: Status-transition guard
For all `(from, to)` in `ProjectStatus²`, `setProjectStatus` succeeds exactly for `(Draft, Approved)` and `(Approved, Completed)`; every other pair returns the identical input state object.
**Validates: Requirements 1.14, 4.3**
### Property 4: Test-case normalization and validation
For any input, a saved test case has trimmed `functionName`, `name`, `testData` and `expectedResult` and contains no blank step. A non-blank `jiraKey` that matches `/^[A-Z][A-Z0-9_]+-\d+$/` after uppercasing and trimming is stored uppercased and trimmed; one that does not match is rejected with "Format Jira key tidak valid, contoh SQABRIMO26-7385"; a blank one leaves the stored test case without a `jiraKey` property. A blank Function, blank name, no non-blank step or blank expected result is rejected with the exact message for that field ("Function wajib diisi", "Nama test case wajib diisi", "Minimal satu test step wajib diisi", "Expected result wajib diisi") and the unchanged state.
**Validates: Requirements 2.2, 2.4, 2.5, 2.6, 2.7, 2.8, 2.13, 2.14**
### Property 5: Contiguous order invariant
For all sequences of `add` and `delete` operations over one or more projects of either mode, the `order` values of each project's test cases, read through `scenarioTestCasesForProject`, are exactly `1..N` ascending, and other projects' test cases are unchanged by an operation on one project.
**Validates: Requirements 2.1, 2.9**
### Property 6: Lock after approval
For any project with status `Approved` or `Completed`, `add`, `update` and `delete` return the unchanged state with the `locked` message.
**Validates: Requirements 2.10**
### Property 7: Test-case round-trip
For every valid list of `ScenarioTestCase` (including `functionName`, and `jiraKey` both present and absent) in a valid state, `deserialize(serialize(state))` equals the state.
**Validates: Requirements 2.12, 11.1, 11.7**
### Property 8: Run-count invariant
For any project, test cases and `results`, `buildProjectRun` yields `total === testCases.length`, `pass + fail + blocked ===` the number of test cases with a non-null result, `results.length === total`, every count at least 0, `projectRunCounts(run).notRun === total - pass - fail - blocked`, and `confluence.status === 'not_sent'`.
**Validates: Requirements 7.3, 7.6, 7.9**
### Property 9: Model-based tally
For any sequence of `set`, `change` and `clear` operations applied both to a run draft and to a reference `Map` holding each test case's final result, `buildProjectRun` over the final draft has `pass`, `fail` and `blocked` equal to the model's tally.
**Validates: Requirements 6.2, 7.10**
### Property 10: Run round-trip with confirmation and Confluence state
For every valid `ProjectRun`, including `result: null` entries, evidence items with their `device`, `confirmedAt`, tester fields and a `confluence` object of any status with any combination of its optional fields present, `deserialize(serialize(state))` returns an equal run.
**Validates: Requirements 6.4, 7.6, 9.13, 11.2, 11.5, 11.7**
### Property 11: Confirmation atomicity
For any `Approved` project and any valid folder link, `confirmProjectRun` returns a state in which exactly one run for that project was added with the given `confirmedAt` and `confluence.status === 'not_sent'`, the project is `Completed` with `confluenceFolderUrl` equal to the trimmed link, `lastFolderUrlByProduct[productId]` equals the same link (other products' entries unchanged), exactly one Activity was added, and the Phase 3 arrays other than `activities` are unchanged. For a project that is not `Approved`, or for a blank, malformed or non-allowlisted link, it returns the unchanged state.
**Validates: Requirements 7.6, 7.13, 7.14, 10.10**
### Property 12: Migration keeps Phase 3 data
For any valid version-1 state, `migrateState` returns a state with `version === STATE_VERSION`, `activeProductId`, `requirements`, `testCases`, `evidence` and `activities` deep-equal to the input, the three Phase 4 arrays empty and `lastFolderUrlByProduct` equal to `{}`; `validateState` accepts it; `migrateState` of its own output is `null`; and `deserialize` returns a valid current-version state unchanged.
**Validates: Requirements 11.3, 11.9**
### Property 13: Corrupt-state fallback unchanged
For any non-JSON string, any JSON that is neither a valid state nor a valid version-1 state, and any state with a malformed Phase 4 item (including a `'manual'` project with a non-null `frdText`, a project with a non-string `confluenceFolderUrl`, a test case without `functionName`, a test case with a `jiraKey` that does not match the Jira key format, an evidence item without `device`, a non-record `lastFolderUrlByProduct`, a run without `confirmedAt` or with an unknown Confluence status), `deserialize` returns `null` and `loadState` returns the seed with `seeded: true`.
**Validates: Requirements 11.2, 11.4**
### Property 14: Id uniqueness
For any state and any sequence of Phase 4 creations with arbitrary, even repeated, seeds, all ids across requirements, test cases, evidence, activities, projects, scenario test cases, runs and run evidence are pairwise distinct, and none equals a seed id of the form `<PREFIX>-<PRODUCT>-<NNN>`.
**Validates: Requirements 1.6, 2.2, 7.6**
### Property 15: Selector ordering
`projectRunsNewestFirst` returns runs in non-increasing `finishedAt` with ties broken by `id` descending (the rule of `compareNewestFirst` in `selectors.ts`), is a permutation of `state.projectRuns`, and does not mutate its input. `projectRunCounts` equals the stored counts.
**Validates: Requirements 10.1, 10.2**
### Property 16: Evidence storage with a fake file system
For any source uri, `importMedia` returns `ok: true` with a uri under `${documentDirectory}evidence/` and the fake fs holds the copy; if the fake `copy` or `makeDirectory` throws, the result is `ok: false` with the Indonesian message and no new file remains. `remove` and `exists` never throw.
**Validates: Requirements 6.5, 6.6, 6.10, 10.6**
### Property 17: Media picker with a fake port
`pickMedia` returns `denied` with the exact message when permission is refused and never calls `launch`; returns `cancelled` when the port reports `canceled` or no asset; returns `picked` with the mapped type otherwise.
**Validates: Requirements 6.7, 6.8, 6.9**
### Property 18: Preservation of Phase 3 behavior
The Phase 3 mutations and selectors give the same results on any state whether the Phase 4 arrays are empty or filled.
**Validates: Requirements 12.4**
### Property 19: Credential round-trip and isolation per Personal Number
With an in-memory fake `SecureStoreLike`, for any two distinct valid Personal Numbers `p1`, `p2` and any non-blank tokens `t1`, `t2`: after `save(p1, t1)` and `save(p2, t2)`, `load(p1)` equals the trimmed `t1` and `load(p2)` the trimmed `t2`; after `clear(p1)`, `load(p1)` is `null` and `load(p2)` is unchanged; the only keys written are `qavolution.confluence.token.p1` and `.p2`. For any Personal Number with a character outside `[A-Za-z0-9._-]` (or empty), `save` returns `ok: false`, `load` returns `null`, and the fake store receives no call.
**Validates: Requirements 8.9, 8.10, 8.15, 8.16, 8.19**
### Property 20: XML escaping
For any string `s` without XML-invalid characters, `unescapeXml(escapeXml(s)) === s`, and `escapeXml(s)` contains no `<`, `>`, `"` or `'` and no `&` that does not start one of `&amp;`, `&lt;`, `&gt;`, `&quot;`, `&apos;`. For any run whose user texts (Function, name, Jira key, test data, steps, expected result, device labels, filenames) are arbitrary strings, every `<` in `buildConfluenceStorageBody` starts a tag from the builder's fixed set (`p`, `strong`, `em`, `s`, `br`, `table`, `tbody`, `tr`, `td`, `ul`, `ol`, `li`, `ac:*`, `ri:*`), and every `&` starts one of the five entities.
**Validates: Requirements 9.4, 9.7, 9.10, 9.26**
### Property 21: Template invariants
For any run with N results and its test cases, the body contains exactly N `<table>` elements in `run.results` order; each table has exactly `7 + DEVICE_LABELS.length` rows whose first-cell labels are, in this order, "No. Test Case", "Function", "Scenario", "Input Data", "Steps", "Expected Result", "Result" and then "Screen Capture (<label>)" for each label of `DEVICE_LABELS` in order; the "No. Test Case" cell of table `i` starts with `TC` plus `i` zero-padded to at least two digits (so the numbers are contiguous 1..N, with 99 followed by 100) and contains the Jira macro exactly when the test case has a `jiraKey`; the Input Data cell has one `<li>` per non-blank test data line (or `-`); the Steps cell has one `<li>` per step; and the body starts with the "TEST SCENARIO DETAIL &amp; SCREEN CAPTURE" and "--copy begin--" paragraphs and contains no wide header row (no `<th>`).
**Validates: Requirements 9.4, 9.5, 9.6, 9.7, 9.22**
### Property 22: Result strikethrough mapping is total
For every value in `['Pass', 'Fail', 'Blocked', null]`, `resultCell` returns the defined text (`PASS | <s>FAILED</s>`, `<s>PASS</s> | FAILED`, `<s>PASS</s> | <s>FAILED</s> — BLOCKED`, `<s>PASS</s> | <s>FAILED</s> — NOT RUN`), and for any run the Result cell of each table equals `resultCell` of that test case's result.
**Validates: Requirements 9.8, 9.23**
### Property 23: Evidence placement
For any run with evidence items carrying any label of `DEVICE_LABELS`, every evidence item is referenced exactly once in the body, inside the expand macro of the "Screen Capture (<its device>)" row of its own test case's table, as `ac:image` for an image and `ac:link` for a video; a device row without evidence contains `<p>-</p>`; and the order of references inside one expand follows the evidence order of the test case.
**Validates: Requirements 9.9, 9.24**
### Property 24: Attachment filenames are unique and deterministic
For any run, `attachmentPlan(run)` has one item per evidence item, its filenames are pairwise distinct and match `^TC\d{2,}_[A-Za-z0-9]+_[1-9]\d*\.[a-z0-9]{1,5}$` (even when two device labels sanitize to the same text, because `k` counts per test case), calling it twice gives equal results, and each filename appears exactly once as `ri:filename` in the body.
**Validates: Requirements 9.11, 9.25**
### Property 25: Partial retry uploads only the failed set
With a fake `ConfluenceClient` and fake `fileExists`, for any run with K attachments and any subset F failing on the first publish: `publishRun` calls `createPage` once (twice only when the first answer is a duplicate title or the title lookup found the title), calls `deps.save` with the page id before the first upload, and returns `'partial'` with `failedAttachments` equal to F in plan order (or `'sent'` when F is empty). A following `retryPublish` with all uploads succeeding calls `createPage` zero times, calls `uploadAttachment` exactly once per filename in F and for no other, and returns `'sent'` with the same `pageId`. When `createPage` fails, the status is `'failed'` without `pageId`, and a retry calls `createPage` exactly once.
**Validates: Requirements 9.3, 9.14, 9.15, 9.16, 9.17, 9.18, 9.27, 11.6**
### Property 26: Credentials never leak
For any session `tokenId` and Personal Access Token of at least 8 characters, and any fake `fetch` behavior (HTTP 302, 400, 401, 403, 404, 500, an HTML 200, a response body that echoes the request headers, a rejected promise whose error message contains the credential, or a timeout), with `console.log`, `console.warn`, `console.error`, `console.info` and `console.debug` spied: no console method is called with a string containing the credential, and the credential does not appear in any `ClientResult.message`, any `ConfluenceState` returned or passed to `deps.save` (`JSON.stringify`), any `PublishOutcome.message` or the `AppState` after `publishRun`. Every request carries at most one of `Cookie` and `Authorization`.
**Validates: Requirements 8.8, 8.13, 8.20, 9.19, 11.10**
### Property 27: Folder link parser round-trip
For any allowlisted host (an allowlisted suffix prefixed by a generated label, or the suffix without its dot), optional context path (`''`, `/confluence`, `/wiki`), optional port, supported form (`viewpage.action`, `spaces`, `display`), space key, numeric page id and title (percent-encoded with `%20` or `+` for spaces), `parseConfluenceFolderUrl` returns `ok` with `baseUrl` equal to `https://<host>[:port]<context>`, the same `pageId` for the first two forms, and the same `spaceKey` and decoded `titleHint` for `spaces` and `display`; a trailing slash, a query string (other than `pageId`) and a fragment do not change the result.
**Validates: Requirements 13.3, 13.4, 13.5, 13.13**
### Property 28: Allowlist safety
For any URL string whose host is not allowlisted (including `bri.co.id.evil.com`, `evilbri.co.id`, IP literals, `user:pass@` forms, `http://` and arbitrary generated hosts), `parseConfluenceFolderUrl` returns an error and never an `ok` link; and with a fake `fetch` and any `baseUrl` whose host is not allowlisted, every `ConfluenceClient` method returns `host_not_allowed` without calling `fetch`, so no credential leaves the device.
**Validates: Requirements 13.1, 13.8, 13.9, 13.10, 13.14**
## Error Handling
All messages are Indonesian and shown inline in the existing `errorBox` style; none throws to the user.
| Situation | Handling | Requirement |
|---|---|---|
| No active product when starting a scenario | "Pilih produk terlebih dahulu" on the Dashboard; nothing created. | R1.3 |
| Blank project title | "Judul project wajib diisi" under the title field. | R1.8 |
| No mode chosen | "Pilih cara membuat scenario". | R1.7 |
| Blank FRD in AI mode | "Dokumen FRD wajib diisi" under the FRD field. | R1.11 |
| Unknown product id | `productUnknown`, project not created. | R1.5 |
| Test case validation | "Function wajib diisi", "Nama test case wajib diisi", "Minimal satu test step wajib diisi", "Expected result wajib diisi" per field. | R2.4 to R2.7 |
| Edit on a non-Draft project | `locked` message; the editor shows the list read-only. | R2.10 |
| Tap on disabled "Generate" | Nothing happens (`onPress` undefined). | R3.3 |
| Review with missing item | Approve button disabled, missing item named. | R4.2 |
| `openProductApp` returns `{ ok: false, message }` | Banner on the run screen; run still opens. | R5.2 to R5.4 |
| Camera or gallery permission denied | "Izin kamera/galeri ditolak. Aktifkan di Pengaturan untuk melampirkan evidence." | R6.8 |
| Picker cancelled / throws | No change / "Gagal membuka kamera/galeri." | R6.7, R6.9 |
| Copy to document directory fails | "Gagal menyimpan evidence. Coba lagi." No item stored. | R6.10 |
| Finish with unfinished test cases | Confirmation dialog before the "Konfirmasi Hasil" screen. | R7.1 |
| `confirmRun` fails (for example the project is no longer Approved) | Its message on the confirmation screen; actions enabled again; nothing published. | R7.6 |
| Folder link blank at confirmation | "Link folder Confluence wajib diisi"; "Hasil sesuai & kirim ke Confluence" disabled. | R7.12 |
| Folder link malformed, not `https`, with `user:pass@`, an IP literal or a host that is not allowlisted | The parser message ("Link Confluence harus diawali https://", "Link folder Confluence tidak dikenali", "Link Confluence tidak boleh berisi username atau password", "Link Confluence harus di domain BRI (*.bri.co.id)"); no run persisted, no request, no credential sent. | R7.13, R13.7 to R13.9, R13.14 |
| Invalid Jira key | "Format Jira key tidak valid, contoh SQABRIMO26-7385" under the field. | R2.13 |
| No device chosen when attaching evidence | "Pilih perangkat terlebih dahulu"; the camera or gallery is not opened. | R6.12 |
| BRIAM session rejected (401, 403, anonymous user, redirect or HTML) and no token stored | Run kept `'not_sent'`; "SSO BRIAM tidak diterima Confluence. Atur token cadangan di menu Profil." | R7.8, R8.6, R8.7 |
| Invalid Personal Number for the SecureStore key | "Personal Number tidak valid untuk penyimpanan token"; nothing written. | R8.10 |
| Blank token on "Simpan" | "Token Confluence wajib diisi". | R8.15 |
| SecureStore write fails | "Token Confluence gagal disimpan". | R8.9 |
| HTTP 401 while using the token | "Token Confluence tidak valid atau kedaluwarsa". | R9.19 |
| HTTP 403 | "Tidak punya izin menulis di space Confluence ini". | R9.19 |
| HTTP 404, or the folder page cannot be found | "Space atau parent page tidak ditemukan"; status `'failed'`. | R9.19, R13.5, R13.6 |
| Network failure or timeout (20 s, 120 s for video) | "Tidak dapat terhubung ke Confluence. Periksa koneksi/VPN". | R9.19, R9.20 |
| Page title "SC - <project>" already exists | One creation with the dated title; if that also fails, "Judul halaman sudah dipakai di space Confluence ini", status `'failed'`. | R9.3 |
| Other HTTP status | "Confluence menolak permintaan (HTTP <status>)". | R9.19 |
| Some attachments fail or evidence file missing | Status `'partial'` with `failedAttachments`; History offers "Kirim ulang". | R9.14, R10.9 |
| Second publish tap while one runs | "Sedang mengirim ke Confluence"; no parallel publish. | R9.16 |
| App killed after page creation | `pageId` was persisted first; retry uploads only the pending attachments. | R11.6 |
| `pageUrl` cannot be opened | "Tidak dapat membuka tautan Confluence". | R10.8 |
| Evidence file missing at view time | "Evidence tidak ditemukan" placeholder. | R10.6 |
| Video playback cannot start | `Linking.openURL` fallback, else "Video tidak dapat diputar." | R10.5 |
| Save to AsyncStorage fails | Existing `saveError` banner "Data gagal disimpan."; in-memory state kept. | R11.1 |
| Stored state corrupt or wrong shape | Existing seed fallback; migration only handles a valid version 1. | R11.3, R11.4 |
| Store still loading | Wrappers return `{ ok: false, errors: { form: 'Data masih dimuat' } }`. | n/a |
## Testing Strategy
- **Tooling.** `jest-expo` with `fast-check ^4.11.0`, as configured. Test files are `.ts` under `src/**/__tests__/` (the `testMatch` ignores `.tsx`): `src/store/__tests__/scenario.*.test.ts`, `src/services/__tests__/{migration,evidenceStorage,mediaPicker,confluence,confluencePublish,confluenceSecrets}.*.test.ts`, `src/utils/__tests__/{confluenceBody,confluenceCredentials,confluenceFolderUrl}.*.test.ts`.
- **No real network.** No test calls a real Confluence or BRIAM endpoint. The client is tested only through an injected fake `fetch`; the orchestrator only through a fake `ConfluenceClient`; `confluenceClient` (the instance bound to global `fetch`) is never called by a test.
- **Pure logic, migration, selectors (Properties 1 to 15, 18).** fast-check against `scenario.ts`, `workspaceStorage.ts` (`validateState`, `migrateState`, `serialize`, `deserialize`, `loadState` with an in-memory `StorageLike`) and the selectors. Examples cover `jiraKey` normalization, `retagEvidenceDevice` (a label outside `DEVICE_LABELS` leaves the results unchanged) and `folderUrlPrefill` (project link, else last link of the product, else empty).
- **Folder link parser (Properties 27 and 28, parser half).** Examples: each of the four URL forms, a `/confluence` context path kept, a trailing slash and a fragment dropped, `+` and `%20` in a display title, `http://`, `user:pass@host`, an IPv4 and an IPv6 literal, a host such as `evilbri.co.id` and `bri.co.id.evil.com` (not allowlisted), and the exact host `bri.co.id` (allowlisted).
- **Confluence body (Properties 20 to 24).** Pure tests plus examples: the example XML above for a fixed test case with and without `jiraKey`, an empty Input Data (`-`), a multi-line Input Data, a Blocked and a Not run Result, a device without evidence (`<p>-</p>`), an evidence item with a device that is not in the labels, TC numbers 99 and 100, CRLF newlines, and `formatPageDate` / `datedPageTitle` for a fixed local date (the test builds the date from local components so it does not depend on the machine time zone).
- **Credentials (Property 19).** The factory is tested with an in-memory `SecureStoreLike`; the test file also calls `jest.mock('expo-secure-store', ...)` so importing the module never loads the native module.
- **Client (Properties 26 and 28, client half, and examples).** A fake `fetch` records URL, method, headers, `credentials`, `redirect` and body. Examples: the `Cookie: iPlanetDirectoryPro=<tokenId>` header for an SSO auth with no `Authorization`, `Authorization: Bearer` for a token with no `Cookie`, `credentials: 'omit'` and `redirect: 'manual'` on every call, the five endpoint URLs with and without a trailing slash on the base, `ancestors` present, `X-Atlassian-Token: no-check` on both writes and a `FormData` `file` part with `{ uri, name, type }` and no explicit `Content-Type`, `pageUrl` from `_links` and the fallback, the 401/403/404/duplicate/500/network mappings, the SSO-rejected cases (401, 403, anonymous user, a 302, a 200 with `text/html`), a non-allowlisted base making no `fetch` call, a `tokenId` with whitespace or `;` rejected before any call, and timeouts with Jest fake timers (abort at 20 s; a video upload not aborted at 20 s but at 120 s).
- **Orchestrator (Property 25 and examples).** Happy path to `'sent'`; invalid or non-allowlisted folder link to `'not_sent'` with no client call; SSO rejected without a token to `'not_sent'` and with a working token to a publish with `Authorization` only; the display form resolved through `findPageByTitle`; the folder page not found to `'failed'`; title already in the space then success with the dated title; HTTP 400 duplicate then success with the dated title; the dated title also failing to `'failed'`; a missing evidence file to `'partial'` without an upload request for it; retry of `'sent'` making no call; a run with no evidence going straight to `'sent'`.
- **Services with fakes (Properties 16, 17).** In-memory `EvidenceFs` and a fake `PickerPort`; `expoAdapters.ts` is never imported by a test.
- **Existing suites.** `preservation.test.ts` (SHA-256 of `LoginScreen.tsx`, `briam.ts`, `tokenStorage.ts`, `theme.ts`) and `bugCondition.test.ts` must pass untouched. Bumping `STATE_VERSION` and making the four new fields required in `AppState` changes fixtures in `persistence.test.ts`, `persistence.p19.test.ts` and the store tests that build an `AppState` (add the three empty arrays and `lastFolderUrlByProduct: {}`); no assertion is edited. `seed.test.ts` is checked for assertions on the exact key set of the seed. `npm test` and `npm run typecheck` must pass.
- **UI and real integrations: manual on device.** In Expo Go 58 and the local APK: both creation modes, the disabled "Generate", the Jira key and Function fields, approval, BRImo opening, results and evidence with the device chooser and re-tagging, the "Konfirmasi Hasil" screen with the folder link field and "Ubah hasil", then (once the user supplies a BRI Confluence folder link) the four checks that decide whether the design works: (1) the BRIAM session cookie is accepted by the real BRI Confluence, or the Personal Access Token fallback works; (2) a page "SC - <project>" is created under the pasted folder; (3) the page layout matches the user's screenshot (one table per test case, struck-through Result, a per-device expand with images); (4) a retry after a forced failure does not duplicate the page. Also the Profile card ("Tes koneksi", the optional token), "Buka di Confluence", a logout/login keeping the token while a second PN does not see it.
- **Not covered by automated tests (stated limits).** React rendering, `BackHandler`, `Alert`, `Linking`, `expo-video` playback, `expoAdapters.ts`, the `confluenceClient` instance bound to the real `fetch`, React Native's `FormData` file upload, cookie-jar behavior and redirect handling of React Native's `fetch` on a device, and the real Confluence server behavior listed under "Confluence API facts". They are kept thin, so the logic that matters is in tested pure modules.
