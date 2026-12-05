# Design Document: Phase 5 PAT Lock

## Overview

Phase 5 adds a lock to the Confluence Personal Access Token (PAT) stored by the Phase 4 `ConfluenceSettingsCard` on the Profile screen. A stored PAT is always locked. Replacing or deleting it requires the user to prove they know the BRIAM password (plus OTP, see D1). The PAT becomes the primary credential for Confluence writes, because the BRIAM SSO cookie is rejected by BRI Confluence.

The change is additive. `LoginScreen.tsx`, `src/services/briam.ts`, `src/utils/tokenStorage.ts` and `src/constants/theme.ts` are not modified. The existing `save` / `load` / `clear` behavior of `confluenceCredentials.ts` is unchanged. Everything new is either a pure module or a thin service with injected `fetch`, clock and storage, so it is testable with jest and fast-check without a device.

## Decisions (defaults pending user confirmation)

The requirements list six open questions. The user has not answered them. These defaults are used by this design and the task list. Each is easy to change because it is isolated in one module.

| # | Open question | Default used | Where it lives |
|---|---|---|---|
| D1 | Password verification method | Require OTP too. The BRIAM login completes (`submitCredentials` then `submitOtp`), and the app discards the resulting session token at once by calling `logoutBriam`. | `briamVerify.ts` |
| D2 | Failed-verification limit | 3 consecutive "Password salah" results, then a 5-minute cool-down, stored per Personal Number in AsyncStorage metadata (not SecureStore, no secrets in it). Messages stay generic. | `verifyAttempts.ts` |
| D3 | Auto-unlock | None. Replacing or deleting the PAT always asks for password + OTP again. | `patLock.ts` (no "unlocked" state exists) |
| D4 | SSO for Confluence writes | Writes use the PAT first. The BRIAM SSO cookie stays only as a read-only fallback and is not used for writes. This changes `publishRun` (via `resolveAuth`). | `confluencePublish.ts` |
| D5 | Extra encryption | None beyond SecureStore (OS keystore). | n/a |
| D6 | Expired PAT | A 401 from Confluence on publish sets the `expired` flag in metadata. The user replaces the PAT through the password gate. The old PAT is not deleted or auto-unlocked. | `patLock.ts`, `confluencePublish.ts` |

**D1 trade-off.** Stopping after the password step is faster, but it tells the BRIAM server the password was correct and still counts as a login attempt. Requiring OTP is slower (the user types two values) and creates a real BRIAM session that must be closed, but a leaked password alone does not unlock the PAT, and the check matches the login flow the user already knows. The cost of D1: if `logoutBriam` fails (it never throws and swallows errors), a short-lived BRIAM session may remain on the server until it expires. The token is never stored locally.

**D2 note.** A wrong OTP after a correct password does not increment the password counter (the password was correct). It shows "Kode OTP salah" and the user may retry the OTP step with a new code. The BRIAM server enforces its own lockout on top of this.

## Architecture

```mermaid
flowchart TD
  Card[ConfluenceSettingsCard / ProfileScreen] --> Lock[utils/patLock.ts<br/>pure state machine]
  Card --> Gate[Password+OTP gate modal]
  Gate --> Att[utils/verifyAttempts.ts<br/>pure, injected clock+storage]
  Gate --> Ver[services/briamVerify.ts]
  Ver --> Briam[services/briam.ts<br/>submitCredentials, submitOtp, logoutBriam]
  Card --> Val[confluence.ts testConnection<br/>GET /rest/api/user/current, Bearer PAT]
  Card --> Store[utils/confluenceCredentials.ts<br/>PAT in SecureStore + metadata]
  Pub[confluencePublish.resolveAuth] --> Store
  Pub --> Val
  Att --> AS[(AsyncStorage: attempts per PN)]
  Store --> SS[(SecureStore: PAT)]
  Store --> AS2[(AsyncStorage: lock metadata per PN)]
```

Flow for "Ganti PAT": card shows locked state, user taps "Ganti PAT", the gate opens, `verifyAttempts` checks the cool-down, `briamVerify` runs password then OTP then `logoutBriam`, on success the card shows the PAT input, the validator checks the new PAT against Confluence, and only then `save` runs and metadata is updated.

## Components and Interfaces

### 1. `src/utils/patLock.ts` (pure, no React, no native import)

```ts
export type PatLockState = 'missing' | 'locked' | 'expired';

export type PatLockEvent =
  | { type: 'saved' }            // validated PAT written to SecureStore
  | { type: 'deleted' }          // PAT removed after a verified password
  | { type: 'expired' }          // Confluence returned 401 on publish
  | { type: 'replaced' };        // new PAT validated and saved after a verified password

export function nextLockState(state: PatLockState, event: PatLockEvent): PatLockState;
export function deriveLockState(hasPat: boolean, meta: PatMetadata | null): PatLockState;
export function maskedHint(token: string): string;   // up to last 4 chars, rest masked
export function patMetaKey(personalNumber: string): string | null;
export function attemptsKey(personalNumber: string): string | null;
```

Transitions (total: every state/event pair returns a valid state; an event that does not apply returns the same state):

| from \ event | saved | replaced | deleted | expired |
|---|---|---|---|---|
| missing | locked | locked | missing | missing |
| locked | locked | locked | missing | expired |
| expired | locked | locked | missing | expired |

`deriveLockState(hasPat=false, _)` is `missing`. With a PAT, the state is `expired` if `meta?.expired === true`, otherwise `locked`. A PAT with no metadata (stored by Phase 4) is `locked` (Requirement 7.5). There is no "unlocked" state (D3).

Key rules reuse `credentialKey`'s Personal Number pattern `^[A-Za-z0-9._-]+$`. `patMetaKey` returns `qavolution.confluence.meta.<pn>` and `attemptsKey` returns `qavolution.confluence.attempts.<pn>`, or `null` for an invalid Personal Number. AsyncStorage accepts any string, but the same rule keeps the three keys consistent and prevents key injection.

### 2. PAT store API in `src/utils/confluenceCredentials.ts` (extended)

The existing `save`, `load`, `clear`, `credentialKey`, `CREDENTIAL_MESSAGES` and `createConfluenceCredentials(store)` signature keep their behavior. Metadata is added through a second, optional injected store:

```ts
export interface MetaStoreLike {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}
export type PatMetadata = {
  lockedAt: number;        // epoch ms
  lastVerifiedAt: number | null; // last successful validator or password gate, epoch ms
  expired: boolean;
};
export interface ConfluenceCredentials {
  /* existing save / load / clear */
  loadMeta(pn: string): Promise<PatMetadata | null>;
  markLocked(pn: string, now: number): Promise<void>;
  markVerified(pn: string, now: number): Promise<void>;
  markExpired(pn: string): Promise<void>;
}
export function createConfluenceCredentials(store: SecureStoreLike, meta?: MetaStoreLike): ConfluenceCredentials;
```

Rules:
- `save` still writes only `{ token }` to SecureStore. The UI calls `markLocked` after a successful `save`. If `save` fails, `markLocked` is not called (Requirement 2.5).
- `clear` additionally removes the metadata key. The SecureStore delete behavior is unchanged. Errors are swallowed as before.
- When `meta` is omitted, the `loadMeta` / `mark*` methods are no-ops returning `null`, so existing callers and tests keep working.
- Metadata contains no token, no password, no hint. `loadMeta` validates the parsed JSON shape and returns `null` on any mismatch.
- `confluenceCredentials` (the default instance) is created with `SecureStore` and `AsyncStorage`.

### 3. `src/services/briamVerify.ts` (password + OTP verifier)

Imports only exported functions from `briam.ts` (`submitCredentials`, `submitOtp`, `logoutBriam`, `BriamError`, type `AuthStep`). `briam.ts` is not edited. If an import turns out to be impossible, the task is reported instead of editing `briam.ts`.

```ts
export type VerifyResult =
  | { ok: true }
  | { ok: false; reason: 'wrong_password' | 'wrong_otp' | 'network' };

export interface BriamVerifyDeps {
  submitCredentials: typeof submitCredentials;
  submitOtp: typeof submitOtp;
  logoutBriam: typeof logoutBriam;
}

/** Two-step flow, used by the gate. */
export interface BriamVerifier {
  start(personalNumber: string, password: string): Promise<
    { ok: true; challenge: AuthStep } | { ok: false; reason: 'wrong_password' | 'network' }
  >;
  finish(challenge: AuthStep, otp: string): Promise<VerifyResult>;
}
export function createBriamVerifier(deps?: BriamVerifyDeps): BriamVerifier;
```

Behavior:
- `start` calls `submitCredentials(pn, password)`. The password is a function parameter only. It is not assigned to a module variable, not placed in a closure that outlives the call, and not logged. The caller (gate) clears its own state variable right after `start` returns, success or failure.
- A `BriamError` with `code === 401` from step 1 is `wrong_password`. Any other error (network, timeout, unrecognized response, missing `code`) is `network` and is not counted as a wrong password (Requirement 4.6).
- `status: 'success'` from step 1 (should not occur, but `submitCredentials` can return it) is handled by calling `logoutBriam(result.tokenId)` and treating it as a verified password with no OTP challenge. In practice `submitCredentials` already ends a stale session and never returns success for a stale one.
- `finish` calls `submitOtp(challenge, otp)`. On success it calls `logoutBriam(token.tokenId)` in a `finally`, drops the reference, and returns `{ ok: true }`. A 401 here is `wrong_otp`. Other errors are `network`.
- The `AuthStep` challenge holds `authId` and callbacks, not the password (OpenAM callbacks from step 1 carry the username value, so the challenge is kept only in gate component state and discarded when the gate closes).
- No `console` calls. Error messages shown to the user come from constants in this file, never from `BriamError.message` (which contains text like "Personal Number, Password, atau OTP salah." that Requirement 4.9 forbids on this screen).

### 4. `src/utils/verifyAttempts.ts` (pure, injected clock + storage)

```ts
export const MAX_FAILURES = 3;
export const COOLDOWN_MS = 5 * 60 * 1000;
export type AttemptState = { failures: number; blockedUntil: number | null };

export function emptyAttempts(): AttemptState;
export function isBlocked(s: AttemptState, now: number): boolean;     // blockedUntil !== null && now < blockedUntil
export function remainingMs(s: AttemptState, now: number): number;
export function recordFailure(s: AttemptState, now: number): AttemptState;
export function recordSuccess(_s: AttemptState): AttemptState;        // resets to emptyAttempts()

export interface AttemptStore { load(pn: string): Promise<AttemptState>; save(pn: string, s: AttemptState): Promise<void>; }
export function createAttemptStore(storage: MetaStoreLike): AttemptStore;
```

- `recordFailure` increments `failures`. When it reaches `MAX_FAILURES`, `blockedUntil = now + COOLDOWN_MS` and `failures` resets to 0 so the next window starts clean after the cool-down. While `isBlocked`, `recordFailure` returns the state unchanged.
- Only `wrong_password` counts. `network` and `wrong_otp` never call `recordFailure`.
- Persisted JSON is `{ failures, blockedUntil }` only. `load` validates the shape and returns `emptyAttempts()` on any error or invalid Personal Number key.
- The gate checks `isBlocked` before every `start` call and does not contact BRIAM while blocked (Requirement 4.8).
- `shortcut: cool-down is wall-clock, so changing the device clock bypasses it, upgrade by also checking a server date if the user asks`.

### 5. PAT validator

No new file. `confluence.ts` already provides `confluenceClient.testConnection(baseUrl, { kind: 'pat', token })`, which performs `GET {base}/rest/api/user/current` with `Authorization: Bearer <token>`, `redirect: 'manual'`, and rejects 401, 403, anonymous users, redirects and HTML. A small helper in the card (or `confluenceCredentials` consumer) maps the result:

- `ok` → proceed to `save` + `markLocked`, message "Terhubung sebagai <displayName>".
- `http` 401/403, `sso_rejected`-like, `bad_response` → "PAT tidak valid atau ditolak Confluence", nothing saved, old PAT kept.
- `network` / `timeout` → "Tidak dapat menghubungi Confluence. Periksa koneksi/VPN Anda.", nothing saved.
- `{base}` comes from `folderUrlPrefill` / `lastFolderUrlByProduct` parsed with `parseConfluenceFolderUrl`, as the card already does for "Tes koneksi".

The result message never contains the token.

### 6. UI: `ConfluenceSettingsCard.tsx` and `ProfileScreen.tsx`

The card derives `lockState` from `deriveLockState(hasToken, meta)` on mount and after each action.

- `missing`: title "Personal Access Token Confluence", short Indonesian hint on where to create a PAT (profile, "Personal Access Tokens", "Create token"), a `secureTextEntry` input (`autoCorrect={false}`, `autoCapitalize="none"`, `autoComplete="off"`, `textContentType="none"`), and the button "Simpan & Kunci". Blank input shows "Token Confluence wajib diisi" with no write. Save runs the validator, then `save`, then `markLocked`, then clears the input and shows "Token Confluence tersimpan dan terkunci".
- `locked`: no input. Shows "PAT tersimpan dan terkunci", the masked hint ("••••••••a1b2", at most 4 trailing characters), and two buttons: "Ganti PAT" and "Hapus PAT". Both open the gate.
- `expired`: same as `locked` plus the text "PAT Confluence ditolak atau kedaluwarsa. Ganti PAT.". "Ganti PAT" opens the gate. Nothing is auto-unlocked (D3, D6).
- Gate modal (new component `PatGateModal` inside the card file or `src/components/PatGateModal.tsx`): step 1 password input (`secureTextEntry`), step 2 OTP input. Shows the cool-down message when `isBlocked`. On cancel or close it clears password, OTP and challenge from state. After the verifier returns, `setPassword('')` runs in a `finally`.
  - After a successful gate for "Ganti PAT": show the PAT input (validator then `save`, `markLocked`). The old PAT stays until the new one is saved (Requirement 3.6).
  - After a successful gate for "Hapus PAT": `Alert` "Hapus PAT Confluence?", then `confluenceCredentials.clear(pn)` and the message "PAT dihapus". The card returns to `missing`.
- On logout the card unmounts, so the modal state is gone and the PAT and metadata remain (Requirement 7.3, 7.4).
- Status line follows the PAT path: "Belum ada PAT", "PAT tersimpan dan terkunci", or "Terhubung sebagai <displayName>" (Requirement 6.3).
- `ProfileScreen.tsx` keeps mounting `<ConfluenceSettingsCard session={session} />`. Changes there are limited to what the card needs (none expected beyond the card file; confirm during the UI task).
- All styles use `colors` from `constants/theme.ts`.

### 7. Publish changes in `confluencePublish.resolveAuth` (D4, D6)

New order:
1. `loadToken()`. If there is a non-blank PAT, call `client.testConnection(base, { kind: 'pat', token })`. On `ok` return the `pat` auth. The cookie is not sent in this request.
2. A 401 or 403 from Confluence on the PAT returns `{ ok: false, reason: 'pat_rejected', message: 'PAT Confluence ditolak atau kedaluwarsa. Ganti di halaman Profil.' }`. The caller marks the PAT expired via `markExpired(pn)`. The PAT is not deleted.
3. No PAT: return `{ ok: false, reason: 'pat_missing', message: 'PAT Confluence belum ada. Tambahkan di halaman Profil.' }` without any Confluence request. The SSO cookie is no longer used for writes. It remains available only for read-only checks (`testConnection` with `kind: 'sso'` is kept in the client, unchanged), but `publishRun` and `retryPublish` never use it to write.
4. A network error returns `reason: 'error'` and does not mark the PAT expired.

`AuthResult` gains the reasons `pat_missing` and `pat_rejected`. The existing `sso_rejected` reason and `PUBLISH_MESSAGES.ssoRejectedHint` are removed or left unused, and the existing tests that assert "SSO first, PAT fallback" are updated (Requirement 10.4). `PublishDeps` gains an optional `onPatRejected?: () => Promise<void>` that the app wires to `markExpired`. The `redirect: 'manual'`, `X-Atlassian-Token: no-check` and host allowlist logic in `confluence.ts` are unchanged.

## Data Models

| Name | Where | Shape | Secret? |
|---|---|---|---|
| PAT | SecureStore `qavolution.confluence.token.<pn>` | `{"token": string}` (unchanged) | yes |
| PAT metadata | AsyncStorage `qavolution.confluence.meta.<pn>` | `{ lockedAt: number, lastVerifiedAt: number \| null, expired: boolean }` | no |
| Attempts | AsyncStorage `qavolution.confluence.attempts.<pn>` | `{ failures: number, blockedUntil: number \| null }` | no |
| Lock state | derived, not stored | `'missing' \| 'locked' \| 'expired'` | no |

Not stored anywhere: the password, the OTP, the BRIAM `tokenId` and `authId` (beyond component state during the gate), and the PAT outside SecureStore. The app's `AppState` (store and its AsyncStorage blob) is not changed and never holds a PAT.

## Error Handling

| Situation | User message (Indonesian) | Effects |
|---|---|---|
| Blank PAT input | Token Confluence wajib diisi | no write |
| SecureStore write fails | Token Confluence gagal disimpan | no `markLocked`; state unchanged |
| Password wrong (401 at step 1) | Password salah | `recordFailure`; old PAT kept |
| Cool-down active | Terlalu banyak percobaan, coba lagi nanti | no request to BRIAM |
| OTP wrong (401 at step 2) | Kode OTP salah | no counter change; gate stays open |
| BRIAM network/timeout/unknown | Verifikasi gagal, coba lagi | not counted as a wrong password |
| Validator 401/403/anonymous/HTML | PAT tidak valid atau ditolak Confluence | nothing saved; old PAT kept |
| Validator network/timeout | Tidak dapat menghubungi Confluence. Periksa koneksi/VPN Anda. | nothing saved |
| Publish, no PAT | PAT Confluence belum ada. Tambahkan di halaman Profil. | publish blocked, no request |
| Publish, Confluence 401/403 | PAT Confluence ditolak atau kedaluwarsa. Ganti di halaman Profil. | `markExpired`; PAT kept |
| Invalid Personal Number characters | (no message beyond existing `pnInvalid`) | no key written or read |

The failure message does not reveal whether a Personal Number exists or whether a PAT is stored (Requirement 3.4). No message includes a token, password, OTP or BRIAM server text.

## Correctness Properties

### Property 1: PAT never leaks
For any PAT string and any sequence of save, validate, publish, expire and clear operations with injected fakes, the PAT value never appears in any captured `console` output, in any error or result message, in the persisted `AppState` JSON, in the AsyncStorage metadata or attempts values, or in navigation params. It appears only as the value written to the fake SecureStore.
_Requirements: 2.2, 2.3, 9.5, 5.1_

### Property 2: Password never persisted or logged
For any password and OTP string, after `createBriamVerifier(fakeDeps).start/finish` with a fake `fetch`, the password does not appear in any stored value (fake SecureStore, fake AsyncStorage), any logged output, any returned object or any message. The fake `submitCredentials` receives it, and that is the only place it is seen.
_Requirements: 4.3, 4.2_

### Property 3: Lock state transitions are total and valid
For every `PatLockState` and every `PatLockEvent`, `nextLockState` returns one of `missing | locked | expired`. `saved` and `replaced` always give `locked`, `deleted` always gives `missing`, and `expired` on `missing` stays `missing`. `deriveLockState` of any PAT without metadata is `locked`. There is no path from `locked` to a state that exposes or auto-unlocks the PAT.
_Requirements: 2.1, 7.1, 7.5, 8.4_

### Property 4: Attempts limit
For any sequence of `recordFailure` and `recordSuccess` calls with a monotonic injected clock: after 3 consecutive failures `isBlocked` is true until `now >= blockedUntil` (5 minutes later) and false after; while blocked the gate makes zero calls to the verifier; a success resets the counter to `{ failures: 0, blockedUntil: null }`; network errors and wrong OTPs never change the counter. State per Personal Number is independent: failures of one PN do not affect another.
_Requirements: 4.7, 4.8, 7.2_

### Property 5: Validator rejects an invalid PAT and never locks it
For any fake Confluence response that is not a 200 JSON non-anonymous user (401, 403, 3xx, HTML, anonymous, malformed, network error, timeout), the validate-then-save flow does not call `save`, does not call `markLocked`, leaves the old PAT and metadata unchanged and returns a message without the token.
_Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 3.2, 3.6_

### Property 6: Publish uses the PAT and never prompts for a password
For any stored PAT, `resolveAuth` and `publishRun` call the client with `{ kind: 'pat' }` only, never with `kind: 'sso'`, never send a cookie, never call the verifier or any password prompt, and a Confluence 401/403 leads to `pat_rejected` plus `markExpired` without deleting the PAT. With no PAT, no Confluence request is made.
_Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 6.1, 6.2_

## Testing Strategy

- **Tooling.** jest (`--watchAll=false`) and fast-check (`numRuns` 100 or more) in `.ts` files under `src/**/__tests__`. No `.tsx` tests. No real BRIAM or Confluence call. Network code is tested through injected fake `fetch` or fake `ConfluenceClient`; SecureStore and AsyncStorage through in-memory fakes. Each property test carries `// Feature: phase5-pat-lock, Property N: <text>`.
- **Pure modules.** `patLock` (examples plus Property 3, key rules for valid and invalid Personal Numbers), `verifyAttempts` (examples plus Property 4 with a fake clock and fake storage, shape validation of corrupt JSON).
- **Metadata round-trip.** `confluenceCredentials` with in-memory fakes: `save` + `markLocked` + `loadMeta` returns the same values; `clear` removes both token and metadata; existing behavior (invalid PN writes nothing, blank token rejected, save failure message) still passes; Property 1 on stored metadata.
- **Verifier.** `briamVerify` with fake `submitCredentials` / `submitOtp` / `logoutBriam` and, separately, a fake `fetch` through the real `briam.ts` functions with `USE_MOCK_BRIAM` mocked off via `jest.mock('../../constants/config')`. Property 2: the password is not found in any stored or logged output. Cases: step-1 401, step-1 network error, step-2 401, success, `logoutBriam` called exactly once with the obtained token on success and never throwing out.
- **Validator.** `confluenceClient` via `createConfluenceClient` with a fake `fetch`: 200 user, 401, 403, anonymous, redirect, HTML, network error. Property 5 on the save flow.
- **Publish.** `confluencePublish` with a fake client: PAT first, no cookie, `pat_missing`, `pat_rejected` plus `markExpired`, network error not marking expired. Property 6. Update the Phase 4 tests that assert "SSO first, PAT fallback".
- **Preservation.** `src/__tests__/preservation.test.ts` stays green: the four protected files are unchanged.
- **Not covered by automated tests.** React rendering, the modal, `Alert`, `secureTextEntry` behavior, real BRIAM and Confluence servers, `logoutBriam` against a live OpenAM. These are verified on device in the last task.
