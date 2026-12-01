# Implementation Plan: Phase 5 PAT Lock

## Overview

The plan builds Phase 5 bottom-up in TypeScript. It starts with the pure lock-state module (`src/utils/patLock.ts`) and the pure attempt limiter (`src/utils/verifyAttempts.ts`). It then extends `confluenceCredentials.ts` with lock metadata without changing the existing save/load/clear behavior, adds the password + OTP verifier service (`src/services/briamVerify.ts`, built only on exported functions of `briam.ts`), covers the Confluence PAT validator (`GET /rest/api/user/current`) with tests, and changes `confluencePublish.resolveAuth` to use the PAT first and never use the SSO cookie for writes. A checkpoint follows. After that the plan rebuilds `ConfluenceSettingsCard` and `ProfileScreen` for the missing, locked and expired states with a password + OTP gate modal, then runs a final checkpoint. The last task is manual device verification by the user.

Defaults D1 to D6 in the design (OTP required, 3 failures and 5-minute cool-down, no auto-unlock, PAT first for writes, no extra encryption, expired PAT replaced through the gate) are used until the user confirms or changes them.

All test tasks, including property-based tests, are required. None is marked optional.

## Conventions (apply to every task)

- App root: `c:\Project_Hackathon_Kiro\QAvolution`. Every script starts with `$env:PATH = "C:\Users\90187245\nodejs\node-v22.23.4-win-x64;$env:PATH"`.
- Use `npx.cmd` / `npm.cmd`, because PowerShell blocks the `.ps1` shims. Install packages only with `npx.cmd expo install <pkg>`. Never hand-edit versions. No new dependency is expected in this phase.
- The terminal is unreliable. Run commands through `cmd /c` or a `.ps1` script with `powershell -NoProfile -ExecutionPolicy Bypass -File <script>`, in the foreground with cwd `c:\Project_Hackathon_Kiro`. Redirect output to a log file in `c:\Project_Hackathon_Kiro` and read the log, which can appear minutes later. Put helper scripts under `QAvolution/scripts`.
- Run Jest once only: `npx.cmd jest --watchAll=false <path>`. Never use watch mode. Do not start the Expo dev server.
- Tests are `.ts` files under `src/**/__tests__` (Jest `testMatch` is `**/src/**/__tests__/**/*.test.ts`). Do not use `.tsx` test files.
- Tests must never call a real BRIAM or Confluence endpoint. Network code is tested only through an injected fake `fetch`, fake `ConfluenceClient` or fake verifier deps; SecureStore and AsyncStorage only through in-memory fakes. Never call the `confluenceClient` instance bound to the global `fetch` from a test.
- Do NOT modify `src/screens/LoginScreen.tsx`, `src/services/briam.ts`, `src/utils/tokenStorage.ts` or `src/constants/theme.ts`. `src/__tests__/preservation.test.ts` hashes them. Adding a verify export to `briam.ts` is NOT allowed: the verifier lives in `src/services/briamVerify.ts` and imports only the already exported functions of `briam.ts` (`submitCredentials`, `submitOtp`, `logoutBriam`, `BriamError`, type `AuthStep`). If that proves impossible, stop and report it instead of editing `briam.ts`. Do not change `USE_MOCK_BRIAM` or any other existing constant.
- Never log, persist (outside SecureStore for the PAT) or put into an error message the PAT, the password, the OTP, the BRIAM `tokenId` or `authId`. Attempt counters and lock metadata hold no secret. Clear password and OTP state variables right after each verifier call, success or failure.
- `confluenceCredentials.ts` keeps its existing behavior: key per Personal Number, Personal Number character check, no log, no token in messages. Existing tests must stay green except those that explicitly assert "SSO first, PAT fallback", which are updated for D4. Do not weaken any assertion.
- Pure modules (`patLock.ts`, `verifyAttempts.ts`) import no React and no native module. Side effects go through injected interfaces.
- Property tests use `fast-check` with `fc.assert(fc.property(...), { numRuns: 100 })` or more. Each carries the tag comment `// Feature: phase5-pat-lock, Property {n}: {property text}`, using the numbering of the design's Correctness Properties.
- All new user-facing text is Indonesian and styled with `colors` from `src/constants/theme.ts`.

## Notes

- Every test task is required. No task carries the `*` optional marker.
- Each property-test task names its design property number and the requirement clauses it validates.
- Tasks in the same wave touch different files, so they can run in parallel.
- Not covered by automated tests: React rendering, the gate modal, `Alert`, `secureTextEntry`, and the real BRIAM and Confluence servers. The `expo export` step in the checkpoints catches import errors that `tsc` misses; task 10 covers the real flow on a device.
- Open Questions 1 to 6 in the requirements stay with the user. The defaults D1 to D6 are marked as pending in the design.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "2.1"] },
    { "id": 1, "tasks": ["1.2", "2.2", "3.1", "4.1", "5.1"] },
    { "id": 2, "tasks": ["3.2", "4.2", "5.2", "6.1"] },
    { "id": 3, "tasks": ["6.2"] },
    { "id": 4, "tasks": ["7"] },
    { "id": 5, "tasks": ["8.1"] },
    { "id": 6, "tasks": ["8.2"] },
    { "id": 7, "tasks": ["9"] },
    { "id": 8, "tasks": ["10"] }
  ]
}
```

## Tasks

- [x] 1. Implement the pure lock-state module
  - [x] 1.1 Implement `src/utils/patLock.ts`
    - Create a NEW pure file. Export `PatLockState` (`'missing' | 'locked' | 'expired'`), `PatLockEvent` (`saved`, `replaced`, `deleted`, `expired`), `nextLockState`, `deriveLockState(hasPat, meta)`, `maskedHint(token)` (at most the last 4 characters visible, the rest masked with `•`, a short token never revealed in full), `patMetaKey(pn)` and `attemptsKey(pn)`
    - Transitions follow the design table and are total. `deriveLockState` returns `missing` without a PAT, `expired` when `meta?.expired === true`, otherwise `locked` (a PAT without metadata is locked). There is no unlocked state
    - Key functions reuse the Personal Number pattern `^[A-Za-z0-9._-]+$` and return `null` for an invalid Personal Number. Prefixes: `qavolution.confluence.meta.` and `qavolution.confluence.attempts.`
    - _Requirements: 2.1, 2.2, 7.1, 7.2, 7.5, 7.6, 8.4_
  - [x] 1.2 Write tests in `src/utils/__tests__/patLock.test.ts` and property test `patLock.p3.test.ts`
    - Examples: every cell of the transition table, `deriveLockState` with and without a PAT and with and without metadata, `maskedHint` for a long token, a 4-character token and an empty token, valid and invalid Personal Numbers for both key functions
    - **Property 3: Lock state transitions are total and valid**
    - **Validates: Requirements 2.1, 7.1, 7.5, 8.4**
    - _Requirements: 2.1, 2.2, 7.1, 7.5, 7.6, 8.4_

- [x] 2. Implement the attempt limiter
  - [x] 2.1 Implement `src/utils/verifyAttempts.ts`
    - Create a NEW pure file. Export `MAX_FAILURES = 3`, `COOLDOWN_MS = 5 * 60 * 1000`, `AttemptState`, `emptyAttempts`, `isBlocked(s, now)`, `remainingMs`, `recordFailure(s, now)`, `recordSuccess`, and `createAttemptStore(storage)` with `load(pn)` and `save(pn, s)` over an injected `MetaStoreLike` (`getItem`, `setItem`, `removeItem`), using `attemptsKey` from `patLock.ts`
    - `recordFailure` blocks for the cool-down on the 3rd failure and resets the failure count; while blocked it returns the state unchanged. `load` validates the JSON shape and returns `emptyAttempts()` on corrupt data, missing data or an invalid Personal Number. Persist only `{ failures, blockedUntil }`
    - Add the comment `shortcut: cool-down is wall-clock, so changing the device clock bypasses it, upgrade by also checking a server date if the user asks`
    - _Requirements: 4.7, 4.8, 7.2_
  - [x] 2.2 Write tests in `src/utils/__tests__/verifyAttempts.test.ts` and property test `verifyAttempts.p4.test.ts`
    - Examples: 2 failures do not block, the 3rd blocks, blocked until exactly `blockedUntil` then free, success resets, per-Personal-Number independence, corrupt JSON gives an empty state, an invalid Personal Number writes nothing
    - **Property 4: Attempts limit** with a fake monotonic clock and an in-memory storage fake
    - **Validates: Requirements 4.7, 4.8, 7.2**
    - _Requirements: 4.7, 4.8, 7.2_

- [x] 3. Extend the PAT store with lock metadata
  - [x] 3.1 Extend `src/utils/confluenceCredentials.ts`
    - Add `MetaStoreLike`, `PatMetadata` (`lockedAt`, `lastVerifiedAt`, `expired`), and the methods `loadMeta`, `markLocked(pn, now)`, `markVerified(pn, now)`, `markExpired(pn)` on `ConfluenceCredentials`. Change `createConfluenceCredentials(store, meta?)` so `meta` is optional; without it the new methods are no-ops and `loadMeta` returns `null`
    - `save` still writes only `{ token }` to SecureStore and its results are unchanged. `clear` also removes the metadata key (errors swallowed). `loadMeta` validates the shape and returns `null` on any mismatch. Metadata uses `patMetaKey` and holds no token or hint. The default `confluenceCredentials` instance is created with `SecureStore` and `AsyncStorage`
    - Do not change `credentialKey`, `CREDENTIAL_MESSAGES`, `CONFLUENCE_KEY_PREFIX`, `save` or `load` behavior
    - _Requirements: 2.1, 2.3, 2.5, 7.1, 7.2, 7.5, 7.6, 10.3_
  - [x] 3.2 Write tests in `src/utils/__tests__/confluenceCredentials.meta.test.ts` and property test `confluenceCredentials.p1.test.ts`
    - Examples: `save` + `markLocked` + `loadMeta` round-trip, `markVerified` updates `lastVerifiedAt`, `markExpired` sets the flag, `clear` removes token and metadata, a failed `save` leaves no metadata, a Phase 4 PAT without metadata derives `locked`, an invalid Personal Number writes no key to either store, corrupt metadata JSON returns `null`, creating the store without `meta` keeps the old behavior. Keep the existing `confluenceCredentials` tests unchanged and green
    - **Property 1: PAT never leaks**, checking that the PAT does not appear in any metadata value, attempts value, message or captured `console` output
    - **Validates: Requirements 2.2, 2.3, 9.5**
    - _Requirements: 2.2, 2.3, 2.5, 7.1, 7.2, 7.5, 7.6, 9.5, 10.3_

- [x] 4. Implement the password + OTP verifier
  - [x] 4.1 Implement `src/services/briamVerify.ts`
    - Create a NEW file that imports only the exported `submitCredentials`, `submitOtp`, `logoutBriam`, `BriamError` and type `AuthStep` from `./briam`. Do not edit `briam.ts`; if an import is impossible, stop and report it
    - Export `VerifyResult`, `BriamVerifyDeps` and `createBriamVerifier(deps = real functions)` returning `start(pn, password)` and `finish(challenge, otp)` as in the design. `start`: step-1 `BriamError` with code 401 gives `wrong_password`, any other error gives `network`. `finish`: success always calls `logoutBriam(tokenId)` once (in a `finally`) and returns `{ ok: true }`; 401 gives `wrong_otp`; other errors give `network`. A step-1 `success` result (no OTP) is logged out and treated as verified
    - Never store or log the password, OTP, `tokenId` or `authId`. Do not keep them in module variables or in a closure that outlives the call. User-facing text comes only from constants in this file (`Password salah`, `Kode OTP salah`, `Verifikasi gagal, coba lagi`), never from `BriamError.message`
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.9, 10.1_
  - [x] 4.2 Write tests in `src/services/__tests__/briamVerify.test.ts` and property test `briamVerify.p2.test.ts`
    - Use fake `submitCredentials` / `submitOtp` / `logoutBriam` deps and, for one end-to-end case, a fake `fetch` through the real `briam.ts` with `jest.mock('../../constants/config')` forcing `USE_MOCK_BRIAM` off. Cover step-1 401, step-1 network error, step-1 unknown response, step-2 401, step-2 network error, success with `logoutBriam` called exactly once with the obtained token, `logoutBriam` rejecting without breaking the result, and no use of `BriamError.message` in the returned text
    - **Property 2: Password never persisted or logged**: for arbitrary password and OTP strings, the string appears in no fake store write, no captured `console` output, no returned object and no message
    - **Validates: Requirements 4.2, 4.3, 4.9**
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.9_

- [x] 5. Cover the Confluence PAT validator
  - [x] 5.1 Add the validate-then-save helper in `src/services/patValidator.ts`
    - Create a NEW file exporting `validateAndStorePat(deps, pn, baseUrl, token)` where `deps` holds `client: ConfluenceClient` and `credentials: ConfluenceCredentials`, and `now: () => number`. It calls `client.testConnection(baseUrl, { kind: 'pat', token })` (`GET /rest/api/user/current` with `Authorization: Bearer`, no cookie) BEFORE any write. On `ok` it calls `save`, then `markLocked` (only if `save` succeeded), and returns `Terhubung sebagai <displayName>` (`Terhubung ke Confluence` without a name). On any failure it returns the Indonesian message from the design and writes nothing. Blank token returns `Token Confluence wajib diisi` without a request. Messages never contain the token
    - Do not change `confluence.ts`; reuse `confluenceClient` and `CONFLUENCE_MESSAGES`
    - _Requirements: 1.4, 2.1, 2.4, 2.5, 3.2, 3.6, 9.1, 9.2, 9.3, 9.4, 9.5_
  - [x] 5.2 Write tests in `src/services/__tests__/patValidator.test.ts` and property test `patValidator.p5.test.ts`
    - Use `createConfluenceClient` with a fake `fetch` and in-memory credential fakes. Cover 200 with a name, 200 without a name, 401, 403, anonymous user, redirect, HTML, network error, timeout, blank token, `save` failure (no `markLocked`), and the old PAT kept when a replacement is rejected
    - **Property 5: Validator rejects an invalid PAT and never locks it**
    - **Validates: Requirements 9.1, 9.2, 9.3, 9.4, 9.5, 3.2, 3.6**
    - _Requirements: 1.4, 2.4, 2.5, 3.2, 3.6, 9.1, 9.2, 9.3, 9.4, 9.5_

- [x] 6. Change publish to use the PAT first
  - [x] 6.1 Update `resolveAuth` in `src/services/confluencePublish.ts`
    - New order: load the PAT; if present, call `testConnection` with `{ kind: 'pat' }` only and return the `pat` auth on success. 401 or 403 returns reason `pat_rejected` with `PAT Confluence ditolak atau kedaluwarsa. Ganti di halaman Profil.` and calls the optional new `PublishDeps.onPatRejected` (wired to `markExpired`); the PAT is not deleted. No PAT returns reason `pat_missing` with `PAT Confluence belum ada. Tambahkan di halaman Profil.` and makes no Confluence request. A network error returns reason `error` and does not mark the PAT expired
    - The SSO cookie is no longer used for writes. Keep the SSO client path in `confluence.ts` unchanged. Extend `AuthResult` with `pat_missing` and `pat_rejected`, and update `publishRun` and `retryPublish` to map them to the outcome messages. Keep `redirect: 'manual'`, the `X-Atlassian-Token` header and the host allowlist. Update every caller of `resolveAuth` (grep first), including the one in `ConfluenceSettingsCard.tsx` ("Tes koneksi"), so the project still type-checks
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 6.1, 6.2, 6.4_
  - [x] 6.2 Update and add tests in `src/services/__tests__/` and add `confluencePublish.p6.test.ts`
    - Update the existing Phase 4 tests that assert "SSO first, PAT fallback" to the PAT-first order (Requirement 10.4) without weakening any other assertion. Add cases for `pat_missing` (no client call), `pat_rejected` (401 and 403, `onPatRejected` called, PAT kept), a network error not marking expired, and a request that never carries both cookie and token
    - **Property 6: Publish uses the PAT and never prompts for a password**
    - **Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.5, 6.1, 6.2**
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 6.1, 6.2, 10.2, 10.4_

- [x] 7. Checkpoint: logic layer
  - Run `tsc --noEmit`, the full Jest suite once (`npx.cmd jest --watchAll=false`), `npx.cmd expo-doctor` and `npx.cmd expo export --platform android` through scripts, with output in log files. Read the logs. Confirm `preservation.test.ts` is green and the four protected files are unchanged (`git diff --stat` shows none of them). Fix any failure in the task that caused it and re-run
  - _Requirements: 10.1, 10.2, 10.3, 10.4_

- [x] 8. Build the Profile UI
  - [x] 8.1 Add the password + OTP gate modal in `src/components/PatGateModal.tsx`
    - Create a NEW component. Props: `visible`, `personalNumber`, `purpose: 'replace' | 'delete'`, `onVerified()`, `onCancel()`. Step 1: `secureTextEntry` password input; step 2: OTP input. It loads the attempt state with `createAttemptStore(AsyncStorage)`, refuses to call the verifier while `isBlocked` and shows `Terlalu banyak percobaan, coba lagi nanti`, records a failure only for `wrong_password`, resets on success, shows `Password salah`, `Kode OTP salah` or `Verifikasi gagal, coba lagi`, clears the password and OTP state in a `finally` after each call, and clears password, OTP and challenge on cancel and on unmount. Inputs use `autoCorrect={false}`, `autoCapitalize="none"`, `autoComplete="off"`, `textContentType="none"`. No `console` calls. Text in Indonesian, colors from `theme.ts`
    - _Requirements: 3.1, 3.3, 3.4, 3.5, 4.1, 4.3, 4.5, 4.6, 4.7, 4.8, 4.9, 8.1, 8.3_
  - [x] 8.2 Rebuild `src/components/ConfluenceSettingsCard.tsx` and check `src/screens/ProfileScreen.tsx`
    - Derive the lock state with `deriveLockState` from the stored PAT and `loadMeta`. `missing`: title "Personal Access Token Confluence", the Indonesian hint on where to create a PAT (profile, "Personal Access Tokens", "Create token"), a hidden input with the required props, and "Simpan & Kunci" that calls `validateAndStorePat`, then clears the input and shows "Token Confluence tersimpan dan terkunci". `locked`: no input, "PAT tersimpan dan terkunci", the `maskedHint`, and "Ganti PAT" and "Hapus PAT", each opening the gate. `expired`: the same plus "PAT Confluence ditolak atau kedaluwarsa. Ganti PAT.". After a verified gate for replace, show the PAT input (old PAT kept until the new one validates and saves); for delete, confirm "Hapus PAT Confluence?" with `Alert`, call `confluenceCredentials.clear(pn)`, show "PAT dihapus" and return to `missing`. Keep "Tes koneksi" working with the PAT. Wire `onPatRejected` to `markExpired` where the card or the publish caller builds `PublishDeps` (grep for `publishRun` callers). Status line: "Belum ada PAT", "PAT tersimpan dan terkunci" or "Terhubung sebagai <displayName>"
    - `ProfileScreen.tsx` keeps mounting the card; change it only if the card needs a new prop, and never touch `LoginScreen.tsx`. No PAT, password or OTP in navigation params, store state or logs
    - Run `tsc --noEmit` through a script and confirm no new errors
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 2.2, 2.4, 2.5, 3.1, 3.2, 3.3, 3.5, 3.6, 6.3, 7.3, 7.4, 8.1, 8.2, 8.3, 8.4, 10.1_

- [x] 9. Final checkpoint
  - Run `tsc --noEmit`, the full Jest suite once, `npx.cmd expo-doctor` and `npx.cmd expo export --platform android` through scripts and read the logs. Confirm all suites are green, `preservation.test.ts` passes, and `git diff --stat` shows no change to `LoginScreen.tsx`, `briam.ts`, `tokenStorage.ts` or `theme.ts`. Grep the new files for `console.` and for any place the password, OTP or PAT is written to storage or a message
  - _Requirements: 10.1, 10.2, 10.3, 10.4_

- [~] 10. Manual device verification (the user runs this)
  - On a device with the dev build, verify: (a) with no PAT, the Profile card asks for a PAT and shows the hint; (b) a bad PAT is rejected and not locked; (c) a valid PAT is saved, the input disappears and only a masked hint shows; (d) after an app restart and after logout and login again, the PAT is still locked; (e) "Ganti PAT" and "Hapus PAT" ask for password then OTP; a wrong password shows "Password salah"; three wrong passwords show the cool-down message and no request is sent for 5 minutes; (f) a correct password + OTP lets you replace or delete the PAT, and a failed replacement keeps the old PAT; (g) publishing an SC document works with the PAT and never asks for a password; (h) with an expired or revoked PAT, publish shows "PAT Confluence ditolak atau kedaluwarsa. Ganti di halaman Profil." and the card shows the expired state; (i) confirm D1 to D6 or request changes
  - _Requirements: 1.1, 1.5, 2.2, 2.4, 3.1, 3.2, 4.5, 4.7, 5.1, 5.4, 7.1, 7.4, 8.1, 8.2, 9.2, 9.3_
