# Requirements Document
## Introduction
Phase 4 of QAvolution adds a scenario testing flow that starts from the Dashboard. The tester picks the product to test and creates a named Project (scenario) in one of two modes. In "Buat manual" mode the tester writes the test cases directly, without any FRD or TRD. In "Generate via AI" mode the tester supplies an FRD (required) and a TRD (optional) as the source for AI generation; until an AI endpoint exists, the tester writes the test cases by hand with the FRD/TRD shown as reference. Each test case has an optional Jira key, a Function, a scenario name, test data, test steps and an expected result. The tester reviews and approves the scenario, jumps to the target product app, records a result and evidence per test case (each evidence item tagged with the device it came from), then confirms the results on a "Konfirmasi Hasil" screen. On that screen the tester also pastes the link of the Confluence folder (parent page) where the result belongs. Confirming saves the run and immediately publishes it, using the BRIAM session from login, as a Confluence page titled "SC - <project title>" under that folder. The page holds one two-column table per test case (No. Test Case, Function, Scenario, Input Data, Steps, Expected Result, Result and one "Screen Capture (<device>)" row per configured device). The run then appears in the History menu under the project title, with its Confluence status. Requirement 13 (folder link, parser and host allowlist) comes last in the numbering but is referenced by Requirements 1, 7, 8 and 9.
The app is built with Expo SDK 58, React Native 0.88, React 19 and TypeScript. It runs in Expo Go 58 and as a locally built APK. App root: `c:\Project_Hackathon_Kiro\QAvolution`. All UI text is in Indonesian and uses the dark gradient theme from `src/constants/theme.ts`. Navigation stays state-based without React Navigation (`src/navigation/RootNavigator.tsx`, `MainTabNavigator.tsx`, `MainTabBar.tsx`, with `MainTab = 'dashboard' | 'workspace' | 'history' | 'profil'`).
### Constraints
The user accepted the following limits for this phase:
1. **Automation is a guided manual run.** A React Native app cannot drive the UI of another app and cannot record the screen of another app automatically. In Phase 4, "automation" means: the app opens the target product app, the tester performs the test steps by hand, returns to QAvolution, sets a result for each test case and attaches evidence that the tester captured (photo or video from the camera or the gallery via `expo-image-picker`). Real automated UI execution and automatic screen recording are out of scope. They are planned for a later host-side Appium runner.
2. **AI scenario generation is out of scope.** No LLM endpoint is available yet. Phase 4 stores the FRD and TRD of an AI-mode project for later use and shows a visible but disabled "Generate" action as a seam. Manual authoring of test cases is the supported path in both modes.
3. **Media is stored as files.** Evidence media is copied into the app document directory via `expo-file-system`. The persisted JSON state (`src/services/workspaceStorage.ts`, one AsyncStorage key, currently `qavolution.phase3.state`) holds only URIs and metadata, never media bytes. Evidence must survive an app restart.
4. **Only Expo-provided native modules.** The feature must run in Expo Go 58 and in the APK, so it uses only Expo modules: `expo-image-picker`, `expo-file-system`, optionally `expo-video`, and the already installed `expo-secure-store` (`~58.0.3`). The first three are not yet listed in `QAvolution/package.json` and must be added at the SDK 58 versions.
5. **Confluence is reached through its REST API with the BRIAM login session.** The app calls the Confluence REST API v1 (`{base}/rest/api/...`) directly from the device, the same way it calls BRIAM today, and sends the session as `Cookie: iPlanetDirectoryPro=<tokenId>`. An optional Personal Access Token per tester (stored on the device in SecureStore) is a fallback. The Confluence base URL, space and parent page come from the folder link the tester pastes, and only `*.bri.co.id` hosts are allowed. The phone must have network access to Confluence (for example through the office VPN).
### Relation to existing code
- Products come from `PRODUCT_APPS` in `src/constants/config.ts` (BRImo `id.co.bri.brimo`; the Qita package is unconfirmed). The `ProductApp` type is defined in `src/types/product.ts` and re-exported by `config.ts`. The active product is the persisted `activeProductId` of the store.
- The target app is opened with `openProductApp` in `src/services/openApp.ts`, which returns `{ ok: true }` or `{ ok: false, message }` and never throws.
- The store lives in `src/store/{StoreProvider,selectors,mutations,seed}` with types in `src/types/workspace.ts`. The existing Phase 3 `TestCase` (title, steps, expectedResult, requirementId, productId, createdAt) and `Evidence` (status `'Pass' | 'Fail' | 'Blocked'`, note, testCaseId, createdAt) types belong to the Workspace modules and remain unchanged. Phase 4 adds its own Project, scenario test case and Project Run records.
- The logged-in user is the `Session` (`personalNumber`, `tokenId`, `loginAt`) from `src/types/session.ts`, stored by `src/utils/tokenStorage.ts` under the SecureStore key `qavolution.session`. `RootNavigator.logout` calls `clearSession`, which deletes only that key. The BRIAM display name comes from `fetchDisplayName(tokenId)` in `src/services/profile.ts`, which returns `null` on any failure.
- The History tab (`src/screens/HistoryScreen.tsx`) currently lists Activities with an Aktif / Arsip filter. The Profile tab (`src/screens/ProfileScreen.tsx`) shows one identity card with the PN, login time and "Keluar".
- Confluence uses the BRIAM SSO session: the live `/json/serverinfo/*` probe confirmed the cookie name `iPlanetDirectoryPro`. `src/utils/tokenStorage.ts` is only read, never changed.
### Assumptions
- **History.** Completed Project Runs appear in a new section of the History tab ("Hasil Scenario"), shown above the existing Activity list. Confirming a run also adds one Activity entry so Quick History reflects it. The existing Activity list, its Aktif / Arsip filter and archive / restore actions keep working unchanged.
- **Blocked and Not run in Confluence.** The template shows only PASS and FAILED. This spec renders Blocked as "<s>PASS</s> | <s>FAILED</s> — BLOCKED" and a test case without a result as "... — NOT RUN". See Open Question 3.
- **One page per confirmed run.** Each confirmed run creates its own Confluence page. A retry never creates a second page for a run whose page already exists.
- **Page title and layout.** The page is titled "SC - <project title>" and follows the user's template: one table per test case, not one wide table (Requirement 9).
- **Confluence access.** Access comes from the BRIAM login session, not from a separately typed token. Whether BRI Confluence accepts that session is unverified (Open Question 1).
## Requirements
### Requirement 1: Dashboard entry, project model and creation modes
**User Story:** As a tester, I want to start a scenario from the Dashboard and choose whether I write it by hand or base it on an FRD and TRD for AI generation, so that each scenario is tied to the product I test and only asks for documents when they are needed.
#### Acceptance Criteria
1. THE system SHALL show a "Buat Scenario Baru" action on the Dashboard screen (`src/screens/DashboardScreen.tsx`).
2. WHEN the tester activates "Buat Scenario Baru" AND an active product is set, THE system SHALL open the new-project form with the active product preselected as the project product.
3. IF the tester activates "Buat Scenario Baru" AND no active product is set, THEN THE system SHALL show the Indonesian message "Pilih produk terlebih dahulu" and direct the tester to the Dashboard product picker without creating a project.
4. WHEN the tester selects a product in the product picker after that prompt, THE system SHALL set it as the active product and open the new-project form for it.
5. THE system SHALL NOT create a Project whose `productId` is missing from `PRODUCT_APPS`.
6. THE system SHALL store each Project with `id`, `title`, `productId`, `mode` (`'manual'` or `'ai'`), `frdText` (string or `null`), `trdText` (string or `null`), `confluenceFolderUrl` (string or `null`), `status` and `createdAt` (ISO 8601).
7. THE system SHALL let the tester choose the mode in the new-project form between "Buat manual" (`'manual'`) and "Generate via AI" (`'ai'`), and SHALL reject saving without a mode with the Indonesian message "Pilih cara membuat scenario".
8. IF the tester saves a Project whose title is empty or contains only whitespace, THEN THE system SHALL reject it and show the Indonesian message "Judul project wajib diisi".
9. WHILE the mode is `'manual'`, THE system SHALL show only the title, product and optional "Link folder Confluence" fields, SHALL NOT show FRD or TRD fields, and SHALL store `frdText = null` and `trdText = null`.
10. WHILE the mode is `'ai'`, THE system SHALL show the title, the product, an "FRD" field, a "TRD (opsional)" field and the optional "Link folder Confluence" field.
11. IF the tester saves an AI-mode Project whose FRD text is empty or contains only whitespace, THEN THE system SHALL reject it and show the Indonesian message "Dokumen FRD wajib diisi".
12. WHEN an AI-mode Project is saved, THE system SHALL store the trimmed FRD text as `frdText`, and SHALL store the trimmed TRD text as `trdText` or `null` when the TRD text is blank.
13. WHEN a Project is created in either mode, THE system SHALL set its status to `Draft`, so an AI-mode Project is saved as Draft with its FRD and TRD kept for later generation.
14. THE system SHALL allow only the status transitions `Draft → Approved` and `Approved → Completed`; any other transition SHALL be rejected and leave the Project unchanged.
15. FOR ALL valid Projects of either mode, saving the Project, then loading the persisted state, SHALL yield a Project equal to the saved one, including `mode`, `frdText`, `trdText` and `confluenceFolderUrl` (round-trip).
16. THE new-project form SHALL show an optional "Link folder Confluence" field in both modes. WHEN the field is non-blank, THE system SHALL validate it with `parseConfluenceFolderUrl` (Requirement 13) and, IF it is invalid or not allowlisted, SHALL reject saving with the parser message and create no Project. WHEN the field is blank, THE system SHALL store `confluenceFolderUrl = null`.
### Requirement 2: Test-case authoring with Function and Jira key
**User Story:** As a tester, I want to write each test case with its Function, scenario name, test data, steps and expected result, so that the result document shows which function every scenario tests.
#### Acceptance Criteria
1. WHILE a Project has status `Draft`, THE system SHALL allow the tester to add, edit and delete its test cases, in both `'manual'` and `'ai'` mode.
2. THE system SHALL store each scenario test case with `id`, `projectId`, `jiraKey` (optional string, for example "SQABRIMO26-7385"), `functionName` ("Function", for example "Login" or "Transfer BI-FAST"), `name` ("Nama test case", the scenario), `testData` ("Data test", may be empty, one item per line), `steps` ("Test step", list of strings), `expectedResult` ("Expected result") and `order`.
3. THE system SHALL show the editor fields in this order: Jira key (opsional), Function, Nama test case (Scenario), Data test, Test step, Expected result.
4. IF the tester saves a test case whose Function is blank, THEN THE system SHALL reject it and show "Function wajib diisi".
5. IF the tester saves a test case whose name is blank, THEN THE system SHALL reject it and show "Nama test case wajib diisi".
6. IF the tester saves a test case with no non-blank step, THEN THE system SHALL reject it and show "Minimal satu test step wajib diisi".
7. IF the tester saves a test case whose expected result is blank, THEN THE system SHALL reject it and show "Expected result wajib diisi".
8. WHEN a test case is saved, THE system SHALL trim its Function, name, test data and expected result, uppercase and trim its Jira key, trim each step and drop blank steps before storing.
9. THE system SHALL display the test cases of a Project as "Test case 1" to "Test case N" in their stored order, and FOR ALL add and delete sequences the displayed numbers SHALL be the contiguous range 1..N with no gaps or duplicates (invariant).
10. WHILE a Project has status `Approved` or `Completed`, THE system SHALL NOT allow its test cases to be added, edited or deleted.
11. WHILE the tester edits an AI-mode Project, THE system SHALL show its FRD text and, when present, its TRD text as read-only reference text.
12. FOR ALL valid scenario test cases, saving and then loading the persisted state SHALL yield equal test cases, including `functionName` and `jiraKey` when present (round-trip).
13. IF the tester saves a test case with a non-blank Jira key that does not match `/^[A-Z][A-Z0-9_]+-\d+$/` after uppercasing and trimming, THEN THE system SHALL reject it and show "Format Jira key tidak valid, contoh SQABRIMO26-7385" and leave the stored data unchanged.
14. THE system SHALL NOT require a Jira key. WHEN the Jira key is blank after trimming, THE system SHALL store the test case without a `jiraKey`.
### Requirement 3: "Generate via AI" seam
**User Story:** As a tester, I want to see where AI generation will appear for an AI-mode project, so that I know it is planned without it changing my data today.
#### Acceptance Criteria
1. WHILE the new-project form is in `'ai'` mode, and WHILE the tester edits an AI-mode Project, THE system SHALL show a "Generate" action in a disabled state.
2. THE system SHALL show the Indonesian note "Fitur AI perlu konfigurasi (endpoint belum tersedia)" next to the disabled action.
3. WHEN the tester taps the disabled action, THE system SHALL NOT add, change or delete any test case, Project or other stored data.
4. THE system SHALL expose the disabled state to accessibility services (for example `accessibilityState={{ disabled: true }}`).
5. THE system SHALL NOT show the "Generate" action for a `'manual'` Project.
### Requirement 4: Review and approval
**User Story:** As a tester, I want to review the full scenario and approve it explicitly, so that the run starts only from a complete, checked scenario.
#### Acceptance Criteria
1. WHEN the tester opens the review screen of a Project, THE system SHALL list the project title, product, mode and every test case as "Test case N" with its Jira key (when present), Function, name, test data, steps and expected result.
2. WHILE the Project has a blank title OR has no valid test case, THE system SHALL show the "Setuju & lanjutkan automation" action disabled and state the missing item in Indonesian.
3. WHEN the tester activates "Setuju & lanjutkan automation" on a Project with a non-blank title and at least one valid test case, THE system SHALL set the Project status to `Approved` and persist it.
4. THE system SHALL allow the tester to return from the review screen to editing while the Project status is `Draft`.
### Requirement 5: Open the target app
**User Story:** As a tester, I want the app to take me to the product app after approval, so that I can execute the steps right away.
#### Acceptance Criteria
1. WHEN a Project becomes `Approved`, THE system SHALL call `openProductApp` for the Project product.
2. IF `openProductApp` returns `{ ok: false, message }`, THEN THE system SHALL show that Indonesian message (for example "Tidak dapat membuka BRImo.") and still open the guided run screen.
3. THE system SHALL make the guided run and result recording independent of whether the target app opened.
4. THE system SHALL offer a "Buka aplikasi lagi" action on the guided run screen that calls `openProductApp` again.
### Requirement 6: Guided run and evidence
**User Story:** As a tester, I want to record a result and attach photo or video evidence for each test case after doing the steps, so that the run has proof of every outcome.
#### Acceptance Criteria
1. WHILE a Project has status `Approved`, THE system SHALL show a guided run screen listing every test case with its Function, steps and expected result.
2. THE system SHALL let the tester set, change or clear one result per test case from `Pass`, `Fail` and `Blocked`.
3. THE system SHALL let the tester attach zero or more evidence items per test case, each captured with the camera or picked from the gallery via `expo-image-picker`.
4. THE system SHALL store each evidence item with `id`, `testCaseId`, `type` (`'image'` or `'video'`), `uri` (a file in the app document directory), `device` (a label from `DEVICE_LABELS`, required) and `capturedAt` (ISO 8601).
5. WHEN the tester attaches media, THE system SHALL copy it into the app document directory via `expo-file-system` and store the URI of the copy.
6. WHILE the run is not confirmed, THE system SHALL let the tester remove or replace any evidence item; WHEN an item is removed or replaced, THE system SHALL delete its copied file.
7. WHEN the tester first uses the camera or the gallery, THE system SHALL request the matching permission.
8. IF the tester denies the camera or gallery permission, THEN THE system SHALL show the Indonesian message "Izin kamera/galeri ditolak. Aktifkan di Pengaturan untuk melampirkan evidence." and keep the run usable without evidence.
9. IF the tester cancels the picker, THEN THE system SHALL leave the evidence of that test case unchanged.
10. IF copying a media file fails, THEN THE system SHALL show an Indonesian error message and SHALL NOT store an evidence item for it.
11. THE system SHALL add the export `DEVICE_LABELS` to `src/constants/config.ts`, with the default `['Huawei', 'Fold', 'iOS']`.
12. WHEN the tester attaches media, THE system SHALL ask which device label from `DEVICE_LABELS` the evidence belongs to and SHALL store it as the `device` of the evidence item. IF no device label is chosen, THEN THE system SHALL show "Pilih perangkat terlebih dahulu" and SHALL NOT open the camera or gallery.
13. WHILE the run is not confirmed, THE system SHALL let the tester change the device label of any evidence item to another label from `DEVICE_LABELS` without changing the file.
14. THE system SHALL reject a device label that is not in `DEVICE_LABELS` when attaching or re-tagging, and leave the evidence unchanged.
### Requirement 7: Finish and result confirmation
**User Story:** As a tester, I want to check a summary of my results and confirm that they are correct before anything is saved or sent, so that only results I agree with reach Confluence.
#### Acceptance Criteria
1. IF some test cases have no result when the tester activates "Selesai" on the guided run screen, THEN THE system SHALL ask for confirmation in Indonesian ("Belum semua test case memiliki hasil. Selesai sekarang?") and, only if confirmed, continue with those test cases as without result.
2. WHEN the tester activates "Selesai" (and confirms when asked), THE system SHALL show the "Konfirmasi Hasil" screen without persisting any run.
3. THE "Konfirmasi Hasil" screen SHALL show a read-only list of "Test case 1" to "Test case N" with each Function, Scenario, Data test, steps, expected result, status (Pass, Fail, Blocked or "Belum ada hasil") and evidence count, plus the totals Passed, Failed, Blocked, Not run and Total.
4. THE "Konfirmasi Hasil" screen SHALL offer the actions "Ubah hasil" and "Hasil sesuai & kirim ke Confluence".
5. WHEN the tester activates "Ubah hasil", THE system SHALL return to the guided run screen with all results and evidence unchanged and SHALL NOT persist anything.
6. WHEN the tester activates "Hasil sesuai & kirim ke Confluence", THE system SHALL first create and persist a Project Run with `id`, `projectId`, `title` (the project title), `productId`, `finishedAt`, `confirmedAt` (ISO 8601), `testerPersonalNumber`, `testerDisplayName` (string or `null`), the per-test-case results and evidence, the counts `pass`, `fail`, `blocked`, `total`, and `confluence.status = 'not_sent'`, and SHALL set the Project status to `Completed` in the same persisted change.
7. WHEN the Project Run is persisted by "Hasil sesuai & kirim ke Confluence", THE system SHALL immediately start publishing it to Confluence as defined in Requirement 9, without a further tap.
8. IF no Confluence credential is accepted when publishing starts (the BRIAM session is rejected and no usable token is stored), THEN THE system SHALL keep the persisted run with `confluence.status = 'not_sent'` and show the Indonesian message "SSO BRIAM tidak diterima Confluence. Atur token cadangan di menu Profil."
9. FOR ALL Project Runs, `total` SHALL equal the number of test cases of the Project at approval, and `pass + fail + blocked` SHALL equal the number of test cases given a result (invariant).
10. FOR ALL sequences of setting, changing and clearing results, the counts of the Project Run SHALL equal the counts computed by a reference model that tallies the final result of each test case (model-based).
11. THE "Konfirmasi Hasil" screen SHALL show a required "Link folder Confluence" field above the action "Hasil sesuai & kirim ke Confluence". It SHALL be prefilled from the Project `confluenceFolderUrl`, else from `lastFolderUrlByProduct` for the product of the Project, else empty.
12. WHILE the field is blank, THE system SHALL keep "Hasil sesuai & kirim ke Confluence" disabled and show "Link folder Confluence wajib diisi".
13. IF the link fails `parseConfluenceFolderUrl` (malformed, not `https`, or not allowlisted), THEN THE system SHALL show the parser message, SHALL NOT persist a run and SHALL leave the Project `Approved`.
14. WHEN "Hasil sesuai & kirim ke Confluence" succeeds, THE system SHALL store the link in the Project `confluenceFolderUrl` and in `lastFolderUrlByProduct` for the product, in the same persisted change as the run and the `Completed` status.
### Requirement 8: Confluence access from the BRIAM login session
**User Story:** As a tester, I want the app to reach Confluence with the session I got when I logged in, and optionally with my own token if that session is not accepted, so that results are published under my account without a separate sign-in and no other user on the same device can use my token.
#### Acceptance Criteria
1. THE system SHALL NOT add `CONFLUENCE_BASE_URL`, `CONFLUENCE_DEPLOYMENT` or a per-product Confluence target. THE base URL, space and parent page SHALL come only from the folder link of Requirement 13.
2. THE system SHALL authenticate to Confluence primarily with the BRIAM SSO session obtained at login, by sending `Cookie: iPlanetDirectoryPro=<tokenId>` (the cookie name confirmed by the live `/json/serverinfo/*` probe) with `credentials: 'omit'`, so the native cookie jar adds nothing.
3. THE system SHALL read the session from the `Session` passed to the screens through navigation (or, read-only, from `src/utils/tokenStorage.ts`), SHALL show no extra login screen for Confluence, and SHALL NOT modify `src/utils/tokenStorage.ts` or `RootNavigator`.
4. WHEN the tester logs out, THE BRIAM session ends, so Confluence access through it ends too. This is expected.
5. WHEN the tester activates "Tes koneksi" and WHEN the first publish call of a run starts, THE system SHALL send `GET {base}/rest/api/user/current`. IF the response is HTTP 200 with a non-anonymous user, THEN THE system SHALL treat the session as accepted and show "Terhubung sebagai <displayName>" ("Terhubung ke Confluence" when no display name is returned).
6. IF the response is HTTP 401 or 403, OR names an anonymous user, OR is a redirect (HTTP 3xx), OR is HTTP 200 or 302 with `Content-Type` `text/html` or a `Location` pointing to an SSO login, THEN THE system SHALL treat the BRIAM session as rejected and show "SSO BRIAM tidak diterima Confluence".
7. THE client SHALL send every request with `redirect: 'manual'` where the runtime supports it and SHALL also detect an HTML content type, because React Native may follow redirects regardless.
8. THE system SHALL let a tester store an optional Personal Access Token per Personal Number and SHALL use it, with `Authorization: Bearer <token>`, only when the BRIAM session check failed. THE client SHALL NEVER send the cookie and a token in the same request.
9. THE system SHALL store the token in SecureStore under the key `qavolution.confluence.token.<personalNumber>`, through the module `src/utils/confluenceCredentials.ts`, and SHALL read and write only the key of the Personal Number of the current session.
10. IF the Personal Number contains a character other than an ASCII letter, a digit, `.`, `-` or `_`, THEN THE system SHALL refuse to save or load a token for it and SHALL NOT write any SecureStore key.
11. WHEN the tester logs out, THE system SHALL keep the stored token, so the same user finds it again after the next login.
12. THE system SHALL send `X-Atlassian-Token: no-check` on every write request (page creation and attachment upload).
13. THE system SHALL NOT write the session token, the cookie value or a Personal Access Token to any log, error message, persisted AsyncStorage state or Confluence page, and SHALL keep them only in memory during a request (session token) or in SecureStore (token).
14. THE system SHALL show an "Integrasi Confluence" card in the Profile tab with the status "Terhubung via BRIAM", "SSO ditolak" or "Token cadangan tersimpan" ("Belum diuji" before the first test), a "Link folder Confluence" input (prefilled with the last link used for the active product), the action "Tes koneksi", and a collapsible, optional "Gunakan Personal Access Token (cadangan)" section with a masked token input and the actions "Simpan" and "Hapus".
15. IF the tester saves a blank token, THEN THE system SHALL reject it with "Token Confluence wajib diisi" and keep the stored token unchanged.
16. WHEN the tester activates "Hapus", THE system SHALL delete only the token of the current Personal Number.
17. WHEN the tester activates "Tes koneksi" without a valid folder link (blank, malformed or not allowlisted), THE system SHALL show the parser message of Requirement 13 and make no request. Otherwise it SHALL run the check of criteria 5 to 8 and show the success or mapped error message.
18. THE system SHALL treat Confluence Cloud (email plus API token, `*.atlassian.net`) as out of scope, because only `*.bri.co.id` hosts are allowlisted by default.
19. FOR ALL valid Personal Numbers and tokens, storing a token for one Personal Number and loading it SHALL return the same token, and storing or deleting the token of one Personal Number SHALL NOT change the token of another (round-trip and isolation).
20. FOR ALL session tokens and Personal Access Tokens, under any server response or failure, the token SHALL NOT appear in any console output, error or result message, persisted state or Confluence state (non-leak).
### Requirement 9: Confluence publish
**User Story:** As a tester, I want my confirmed results published directly as a Confluence page titled "SC - <project>" with one table per test case, so that the scenario and screen-capture document is ready without copying anything by hand.
#### Acceptance Criteria
1. WHEN a confirmed run is published, THE system SHALL resolve the space and parent page from the folder link (Requirement 13) and create one page with `POST {base}/rest/api/content`, with `type: 'page'`, `space: { key }`, `ancestors: [{ id: parentPageId }]` and `body.storage` with `representation: 'storage'`.
2. THE system SHALL title the page "SC - <project title>" (for example "SC - Fast Onboarding BRImo to Qita via QRIS").
3. BEFORE creating the page, THE system SHALL check `GET {base}/rest/api/content?spaceKey=<key>&title=<title>` for a page with that exact title in the space. IF one exists, OR page creation returns HTTP 400 with a message containing "already exists", THEN THE system SHALL create the page once as "SC - <project title> (<dd MMM yyyy HH:mm>)", using Indonesian month abbreviations and the device local time of `confirmedAt`. IF that also fails, THEN THE system SHALL fail with an Indonesian message.
4. THE system SHALL build the page body in Confluence storage format with a pure function `buildConfluenceStorageBody`. The body SHALL start with the paragraph `<p><strong>TEST SCENARIO DETAIL &amp; SCREEN CAPTURE</strong></p>` and the paragraph `<p><em>--copy begin--</em></p>`, and SHALL contain no Produk, Tester, Tanggal or totals header and no italic "*) coret salah satu..." line.
5. THE body SHALL then contain, for each test case of the run in order, one separate two-column table (label column in bold, value column), with exactly `7 + DEVICE_LABELS.length` rows in this fixed order: "No. Test Case", "Function", "Scenario", "Input Data", "Steps", "Expected Result", "Result", then one "Screen Capture (<device label>)" row per entry of `DEVICE_LABELS` in configured order. No other layout, in particular no wide single table, SHALL be produced.
6. THE "No. Test Case" value SHALL be `TC{NN} : ` followed by the Jira issue macro `<ac:structured-macro ac:name="jira"><ac:parameter ac:name="key">KEY</ac:parameter></ac:structured-macro>`, then ` - ` and the scenario name, when the test case has a `jiraKey`; otherwise it SHALL be `TC{NN} - <scenario name>`. `NN` is the test case number padded to two digits (TC01 to TC99, then TC100).
7. THE "Function" value SHALL be the Function, the "Scenario" value the test case name, the "Input Data" value a `<ul>` with one `<li>` per non-blank line of the test data ("-" when there is none), the "Steps" value an `<ol>` with one `<li>` per step, and the "Expected Result" value the expected result, with newlines in text rendered as `<br/>`.
8. THE "Result" value SHALL strike through the result that did not happen with `<s>`: Pass gives `PASS | <s>FAILED</s>`, Fail gives `<s>PASS</s> | FAILED`, Blocked gives `<s>PASS</s> | <s>FAILED</s> — BLOCKED`, and no result gives `<s>PASS</s> | <s>FAILED</s> — NOT RUN`. The Blocked and Not run renderings are an assumption (Open Question 3).
9. EACH "Screen Capture (<device>)" value SHALL be an expand macro `<ac:structured-macro ac:name="expand"><ac:parameter ac:name="title">Click here to expand...</ac:parameter><ac:rich-text-body>...</ac:rich-text-body></ac:structured-macro>`. Its body SHALL hold the evidence of that test case with that device: each image as `<ac:image ac:height="250"><ri:attachment ri:filename="..."/></ac:image>` and each video as `<ac:link><ri:attachment ri:filename="..."/></ac:link>`, or `<p>-</p>` when there is none.
10. THE system SHALL XML-escape every user-supplied text (`&`, `<`, `>`, `"`, `'`) placed in the page body, so no user text can add markup; the page title is sent as plain JSON text and is not XML-escaped.
11. THE system SHALL name each evidence attachment `TC{NN}_{device}_{k}.{ext}`, where `NN` is the test case number padded to two digits, `device` is the device label with every character other than `A-Za-z0-9` removed, `k` is the 1-based position of the evidence item in that test case and `ext` is the file extension, so the names are unique within the page and the same run always yields the same names.
12. WHEN the page is created, THE system SHALL upload every evidence file with `POST {base}/rest/api/content/{id}/child/attachment` as multipart field `file` with the header `X-Atlassian-Token: no-check`.
13. THE system SHALL record per run `confluence: { status: 'not_sent' | 'sent' | 'partial' | 'failed', pageId?, pageUrl?, publishedAt?, failedAttachments?, lastError? }`, with `pageUrl` built from the response `_links.base` plus `_links.webui`.
14. WHEN the page is created and every attachment uploads, THE system SHALL set the status to `'sent'` with `pageId`, `pageUrl` and `publishedAt`.
15. IF the page is created but one or more attachments fail to upload (including an evidence file that no longer exists), THEN THE system SHALL set the status to `'partial'`, keep `pageId` and `pageUrl`, and store the names of the failed attachments in `failedAttachments`.
16. IF page creation fails, or the folder cannot be resolved, THEN THE system SHALL set the status to `'failed'` with `lastError` and no `pageId`. IF no credential is accepted (Requirement 8.6 and no usable token), THEN THE system SHALL keep the status `'not_sent'` with the Indonesian message.
17. WHEN the tester retries a `'partial'` run, THE system SHALL upload only the attachments in `failedAttachments` to the existing page and SHALL NOT create another page.
18. WHEN the tester retries a `'failed'` or `'not_sent'` run, THE system SHALL create the page and upload all attachments as in criteria 1 to 14.
19. THE system SHALL map errors to Indonesian messages: "SSO BRIAM tidak diterima Confluence" (session rejected), HTTP 401 with a token "Token Confluence tidak valid atau kedaluwarsa", HTTP 403 "Tidak punya izin menulis di space Confluence ini", HTTP 404 "Space atau parent page tidak ditemukan", network failure or timeout "Tidak dapat terhubung ke Confluence. Periksa koneksi/VPN".
20. THE system SHALL abort a Confluence request after 20 seconds, except a video attachment upload, which SHALL be aborted after 120 seconds.
21. THE system SHALL call Confluence through a `ConfluenceClient` interface (`src/services/confluence.ts`) with an injectable `fetch`, so the calls can later move to the backend without changing the publish logic.
22. FOR ALL runs with N test cases, the body SHALL contain exactly N tables in test case order, each with exactly `7 + DEVICE_LABELS.length` rows in the fixed label order of criterion 5, and the test case numbers SHALL be zero-padded to at least two digits and contiguous 1..N (template invariants).
23. FOR ALL values of `Pass`, `Fail`, `Blocked` and no result, the Result row SHALL render the defined strikethrough text of criterion 8 (total mapping).
24. FOR ALL runs, every evidence item SHALL appear exactly once, inside the expand macro of its own device row of its own test case, and nowhere else (evidence placement).
25. FOR ALL runs, the attachment filenames SHALL be pairwise distinct, match `^TC\d{2,}_[A-Za-z0-9]+_[1-9]\d*\.[a-z0-9]{1,5}$`, and be the same on every call (filename uniqueness).
26. FOR ALL user strings, the body SHALL contain no unescaped user `<` or `&`, and unescaping the escaped form of a string SHALL return the original string (escaping round-trip).
27. FOR ALL runs with any set of attachments failing on the first publish, a retry SHALL upload exactly the failed set and SHALL never call page creation again (partial-retry property).
### Requirement 10: Project Runs in History with Confluence status
**User Story:** As a tester, I want to see completed scenarios in History under their project titles with their Confluence status, so that I can review results, open the page or send it again.
#### Acceptance Criteria
1. THE system SHALL show a "Hasil Scenario" section in the History tab that lists every confirmed Project Run titled with its project title, newest `finishedAt` first.
2. THE system SHALL show for each Project Run its product, finish time and the counts Pass / Fail / Blocked / total.
3. WHEN the tester expands a Project Run, THE system SHALL list "Test case 1" to "Test case N" with each Function, name, result (or "Belum ada hasil") and evidence thumbnails.
4. WHEN the tester taps an image evidence item, THE system SHALL show the image in full view.
5. WHEN the tester taps a video evidence item, THE system SHALL play it in the app via `expo-video` or, if in-app playback is unavailable, open it with an external player.
6. IF an evidence file is missing on disk, THEN THE system SHALL show the Indonesian placeholder "Evidence tidak ditemukan" instead of failing.
7. THE system SHALL show a Confluence badge on each Project Run: "Terkirim" for `'sent'`, "Sebagian terkirim" for `'partial'`, "Gagal" for `'failed'` and "Belum dikirim" for `'not_sent'`, with `lastError` shown when present.
8. WHEN the tester activates "Buka di Confluence" on a `'sent'` run, THE system SHALL open its `pageUrl` with `Linking.openURL`, and IF opening fails THEN THE system SHALL show "Tidak dapat membuka tautan Confluence".
9. WHEN the tester activates "Kirim ulang" on a `'partial'` or `'failed'` run, or "Kirim ke Confluence" on a `'not_sent'` run, THE system SHALL publish it as defined in Requirement 9 and update the badge.
10. WHEN a Project Run is confirmed, THE system SHALL add one Activity entry describing it, and the existing Activity list with its Aktif / Arsip filter and archive / restore actions SHALL keep their current behavior.
### Requirement 11: Persistence and seeding
**User Story:** As a tester, I want projects, runs, evidence and their Confluence status kept on the device across restarts, so that I do not lose test results or send a page twice.
#### Acceptance Criteria
1. THE system SHALL persist Projects, scenario test cases and Project Runs in the same AsyncStorage-backed state as Phase 3, using `src/services/workspaceStorage.ts`, under `STATE_VERSION` 2.
2. THE version-2 shape check (`validateState`) SHALL cover Project `mode`, `frdText`, `trdText` and `confluenceFolderUrl`, scenario test case `functionName` and the optional `jiraKey` (when present it matches the Jira key format), evidence `device`, `lastFolderUrlByProduct` (a record of strings), and Project Run `confirmedAt`, `testerPersonalNumber`, `testerDisplayName` and the `confluence` object.
3. WHEN the persisted state comes from `STATE_VERSION` 1, THE system SHALL migrate it by keeping all existing Phase 3 data and adding empty Phase 4 collections, including an empty `lastFolderUrlByProduct`.
4. IF the persisted state is corrupt or fails the shape check, THEN THE system SHALL apply the existing Phase 3 fallback unchanged.
5. THE system SHALL store only URIs and metadata of evidence in the persisted state, never media bytes, and SHALL never store the BRIAM session token or a Confluence token in it.
6. WHEN a Confluence page has been created for a run, THE system SHALL persist its `pageId` before uploading attachments, so a retry after an app restart does not create a second page.
7. FOR ALL valid states containing Projects, Project Runs with Confluence state, and evidence, saving and then loading the state SHALL yield an equal state (round-trip).
8. WHEN the app restarts, THE system SHALL show every previously attached evidence item whose file still exists in the app document directory.
9. WHEN the store is seeded on first run, THE system SHALL start with the Phase 3 seed data and empty Phase 4 collections.
10. THE system SHALL NOT store the BRIAM session token, the cookie value or a Personal Access Token in the persisted state, and SHALL store `confluenceFolderUrl` and `lastFolderUrlByProduct` values only when the link passed `parseConfluenceFolderUrl`, so they never contain credentials.
### Requirement 12: Preservation
**User Story:** As the product owner, I want earlier phases to keep working, so that Phase 4 adds a feature without breaking login, open-app or the workspace.
#### Acceptance Criteria
1. THE system SHALL keep the Phase 1 BRIAM login and logout behavior unchanged.
2. THE system SHALL keep `src/screens/LoginScreen.tsx`, `src/services/briam.ts`, `src/utils/tokenStorage.ts` and `src/constants/theme.ts` byte-identical, so the SHA-256 checks in `src/__tests__/preservation.test.ts` keep passing.
3. THE system SHALL keep the Phase 2 "Buka aplikasi" action in the Dashboard product picker and the behavior of `openProductApp` unchanged.
4. THE system SHALL keep the Phase 3 Workspace modules (Requirement Analyzer, Test Case Studio, Evidence & Reporting), the four bottom tabs and the existing `TestCase` and `Evidence` types working unchanged.
5. THE system SHALL keep the existing constants in `src/constants/config.ts` (including `USE_MOCK_BRIAM` and the BRIAM settings) unchanged and add only the new exports `DEVICE_LABELS` and `CONFLUENCE_ALLOWED_HOST_SUFFIXES`. THE system SHALL NOT add `CONFLUENCE_BASE_URL`, `CONFLUENCE_DEPLOYMENT` or a per-product Confluence target.
6. THE system SHALL show all new UI text in Indonesian and style it with the existing theme.
7. THE system SHALL run in Expo Go 58 and in the local APK using only Expo-provided native modules.
### Requirement 13: Confluence folder link, parser and host allowlist
**User Story:** As a tester, I want to paste the link of the Confluence folder where my scenario page belongs, and I want the app to send my BRIAM session only to BRI's Confluence, so that the page lands in the right place and my session cannot leak to another host.
#### Acceptance Criteria
1. THE system SHALL add the exports `DEVICE_LABELS` (default `['Huawei', 'Fold', 'iOS']`, see Requirement 6) and `CONFLUENCE_ALLOWED_HOST_SUFFIXES` (default `['.bri.co.id']`) to `src/constants/config.ts`. A host SHALL count as allowlisted WHEN it equals a suffix without its leading dot, or ends with the suffix including its leading dot.
2. THE system SHALL store each Project with `confluenceFolderUrl` (string or `null`), the link of the Confluence "folder", which is the parent page under which the SC page is created.
3. THE system SHALL provide a pure function `parseConfluenceFolderUrl(url, allowedSuffixes)` that returns `{ baseUrl, pageId?, spaceKey?, titleHint? }` or an error with an Indonesian message, and supports these forms: `https://host[/context]/pages/viewpage.action?pageId=123`, `https://host[/context]/spaces/SPACE/pages/123/Title`, the Cloud form `https://x.atlassian.net/wiki/spaces/SPACE/pages/123/Title`, and `https://host[/context]/display/SPACE/Title`.
4. THE system SHALL preserve a context path such as `/confluence` or `/wiki` in `baseUrl`, and SHALL NOT include a trailing `/`, the query string or the fragment in it.
5. FOR the `display` form, which carries no page id, THE system SHALL return `spaceKey` and the URL-decoded `titleHint`, and the publish step SHALL resolve the page id with `GET {base}/rest/api/content?spaceKey=SPACE&title=<decoded Title>&type=page`.
6. WHEN a page id is known, THE system SHALL call `GET {base}/rest/api/content/{pageId}?expand=space` before creating the page and SHALL use the returned `space.key` as the space of the new page and the page id as its parent (ancestor).
7. IF the link is blank, THEN THE parser SHALL return "Link folder Confluence wajib diisi". IF the link does not start with `https://`, THEN it SHALL return "Link Confluence harus diawali https://". IF the link matches none of the supported forms or has no usable page id, space or title, THEN it SHALL return "Link folder Confluence tidak dikenali".
8. IF the host is not allowlisted, THEN THE parser SHALL return "Link Confluence harus di domain BRI (*.bri.co.id)", and THE system SHALL NOT make any request to that host and SHALL NOT send any credential to it.
9. THE parser SHALL reject a link that contains credentials in the authority (`user:pass@host`) with "Link Confluence tidak boleh berisi username atau password", and SHALL reject an IPv4 or IPv6 literal host with the allowlist message unless the literal is allowlisted.
10. THE Confluence client SHALL check the allowlist again on every request and SHALL NOT follow a redirect, so a response that redirects to another host is never followed with a credential.
11. THE system SHALL ask for the folder link on the "Konfirmasi Hasil" screen (Requirement 7) and MAY ask for it, optionally, at project creation (Requirement 1).
12. THE system SHALL remember the last link used for a product in `lastFolderUrlByProduct` in the persisted AsyncStorage state (never in SecureStore), updated on each confirmed run.
13. FOR ALL URLs built from a generated allowlisted host, optional context path, a supported form, a space key, a page id and a title, parsing SHALL return the same `baseUrl`, `pageId` (or `spaceKey` and `titleHint` for the display form) as the values used to build the URL (round-trip).
14. FOR ALL URLs whose host is not allowlisted, no request SHALL be made and no credential SHALL leave the device (allowlist safety).
## Open Questions
1. **BRI Confluence base URL and cookie acceptance (UNVERIFIED)**: What is the base URL of BRI's Confluence (it must be under `*.bri.co.id`), and does it accept the BRIAM `iPlanetDirectoryPro` cookie on its REST API? This works only if Confluence sits behind the same OpenAM (agent/SSO). If Confluence uses SAML through BRIAM instead, the cookie alone will not authenticate and the optional Personal Access Token fallback is needed. React Native may also let the native cookie jar override a manually set `Cookie` header on iOS, and a native HTTP stack may forward the header on a redirect; the manual device test (task 9) must verify both. Confluence Cloud (`*.atlassian.net`, email plus API token) is out of scope because only `*.bri.co.id` is allowlisted by default.
2. **Device labels**: Is `DEVICE_LABELS` fixed (Huawei, Fold, iOS) for all projects, or should it be set per project?
3. **Blocked and Not run in the Result row**: The template only shows PASS and FAILED. This spec renders a Blocked test case as "<s>PASS</s> | <s>FAILED</s> — BLOCKED" and a test case without a result as "<s>PASS</s> | <s>FAILED</s> — NOT RUN". Is that right, or should they map to FAILED or be left out?
4. **Jira key**: Should `jiraKey` be required? Does the Jira issue macro work on BRI Confluence (it needs an application link to Jira, and may need a `server` parameter)?
5. **Title collision**: When "SC - <project title>" already exists in the space, this spec creates "SC - <project title> (<dd MMM yyyy HH:mm>)". Should it instead update the existing SC page?
6. **"--copy begin--" line**: Should the page keep the italic "--copy begin--" line from the template?
7. **AI provider and endpoint**: Which LLM provider and endpoint will generate test cases from the FRD/TRD text, and how are credentials supplied? Until answered, "Generate" stays disabled.
8. **Re-run and editing**: Can a completed Project be run again (creating a second Project Run and a second page) or edited back to Draft?
9. **Overlap with Phase 3**: The Phase 3 Test Case Studio and Evidence & Reporting modules also record test cases and Pass/Fail/Blocked evidence. Should they later merge into this project flow? This spec keeps both separate and does not resolve the overlap.
