# Implementation Plan: Phase 5 API Gateway + Integration Service

## Overview
Phase 5 builds the log gateway first, then the integration layer for outbound calls. Decisions from the requirements review:
- Log first. The frontend does not move login to the backend in this phase. It only sends a request ID and error reports.
- Confluence is deferred. Only the BRIAM adapter is built.
- Retention of 14 days and the Asia/Jakarta timezone are confirmed.

The backend is in `c:\Project_Hackathon_Kiro\backend` (Express 5, TypeScript, Jest with supertest). The frontend is in `c:\Project_Hackathon_Kiro\QAvolution`.

All test tasks, including property-based tests, are required. None is marked optional.

## Conventions (apply to every task)
- Backend root: `c:\Project_Hackathon_Kiro\backend`. Run the type check with `npm.cmd run typecheck`, and run the test suite once with `npm.cmd test`.
- Frontend root: `c:\Project_Hackathon_Kiro\QAvolution`. Run a single test file once with `npx.cmd jest <path>` and the full suite once with `npx.cmd jest`.
- Do NOT modify `QAvolution/src/services/briam.ts`, `QAvolution/src/screens/LoginScreen.tsx`, `QAvolution/src/utils/tokenStorage.ts`, or `QAvolution/src/constants/theme.ts`. The preservation test hashes them. In `QAvolution/src/constants/config.ts`, only add exports. Do not change existing constants.
- Keep the existing backend suite green. Do not weaken any existing assertion. Existing `HttpBriamClient` tests must pass without changes.
- Never log, or put into an error message, a password, OTP, `tokenId`, JWT, `Authorization`, `Cookie`, or `iPlanetDirectoryPro` value.
- Tests never touch the real network or the real disk. Inject a fake `fetch`, a memory sink, and a fake clock.
- Property tests use `fast-check` with `numRuns: 100`. Each carries the comment `// Feature: phase5-api-gateway, Property {n}: {property text}`, using the numbering of `design.md` section 7.
- User-facing text is Indonesian.

## Tasks

- [x] 1. Logging foundation
  - [x] 1.1 Add logging configuration
    - In `backend/src/config/env.ts`, add `LOG_DIR` (default `./logs`), `LOG_RETENTION_DAYS` (default 14, range 1-365), `LOG_TZ` (default `Asia/Jakarta`), `LOG_TO_CONSOLE` (default true in development), and `LOG_ENABLED` (default true, false when `NODE_ENV=test`)
    - Add the same variables with comments to `backend/.env.example`
    - Add `logs/` to `backend/.gitignore`
    - Add tests for the defaults and for an invalid `LOG_RETENTION_DAYS` in `backend/tests/env.logging.test.ts`
    - _Requirements: 1.4, 1.6, 1.9_
  - [x] 1.2 Implement the log entry schema and helpers
    - Create `backend/src/logging/logEntry.ts`. Export a `LogEntry` type and an allowlist of fields: `ts, level, source, event, requestId, method, path, status, durationMs, errorCode, sessionRef, target, operation, attempts, screen, appVersion, platform, message`
    - Export `pickAllowed(entry)`, which drops every field outside the allowlist
    - Export `sanitizeText(value, max = 500)`, which removes control characters (including `\r` and `\n`) and truncates
    - Export `sessionRef(sessionId)`, which returns the first 8 hex characters of SHA-256
    - Export `logFileName(date, tz)`, which returns `log-YYYY-MM-DD.log` using the local date in the given timezone
    - Write `backend/tests/logging.entry.test.ts` with Property 1 (file name matches the local date in the timezone, including the 23:59:59 and 00:00:00 boundaries), Property 3 (only allowlisted fields survive), and Property 4 (a message with any control characters serializes to one line)
    - _Requirements: 1.4, 1.5, 2.1, 2.3, 2.4_
  - [x] 1.3 Implement the logger and sinks
    - Create `backend/src/logging/logger.ts` with `createLogger(sink)` exposing `info`, `warn`, and `error`. Each call applies `pickAllowed`, sets `ts`, and writes one entry
    - Create `backend/src/logging/fileLogSink.ts`. It serializes each entry as one JSON line, appends it to `LOG_DIR/<logFileName>`, and serializes writes through a single queue. Write failures are caught and reported to stderr once per error code. Export `cleanupOldLogs(dir, retentionDays, now)`, which deletes only files matching `^log-\d{4}-\d{2}-\d{2}\.log$` that are older than the retention period
    - Create `backend/src/logging/memoryLogSink.ts` for tests
    - Write `backend/tests/logging.sink.test.ts` with Property 6 (retention deletes only matching old files; `.env`, `notes.txt`, and `log-x.log` are untouched) and Property 9 (a sink that throws does not change the outcome of `logger.info`)
    - _Requirements: 1.4, 1.5, 1.6, 1.8_

- [x] 2. Log gateway (FE <> BE)
  - [x] 2.1 Request context middleware
    - Create `backend/src/gateway/requestContext.ts`. It reads `X-Request-Id`, accepts it if it matches `/^[A-Za-z0-9_-]{8,64}$/`, and otherwise generates `crypto.randomUUID()`. It stores the ID in `AsyncLocalStorage`, exports `currentRequestId()`, and sets the `X-Request-Id` response header
    - Write `backend/tests/gateway.requestContext.test.ts` with Property 5 (a valid header is reused unchanged, an invalid one is replaced, the response header matches, and `currentRequestId()` inside an async callback returns the same ID)
    - _Requirements: 1.2_
  - [x] 2.2 Access log middleware and error handler changes
    - Create `backend/src/gateway/accessLog.ts`. It writes one `http_request` entry on `res.on('finish')` with `method`, `path` (no query string, using the route pattern when available), `status`, `durationMs`, `requestId`, `errorCode` from `res.locals`, `sessionRef` from `res.locals.sessionId`, and level `error` for 5xx, `warn` for 4xx, or `info`
    - In `backend/src/middlewares/errorHandler.ts`, take a logger, add `requestId` to the error body, and set `res.locals.errorCode`. For unknown errors, log only `err.name`
    - In `backend/src/middlewares/auth.ts`, set `res.locals.sessionId` after a valid token
    - Write `backend/tests/gateway.accessLog.test.ts` with Property 2 (requests to `/api/auth/login` and `/api/auth/otp` that send a password, OTP, or token produce no log line containing those values) and check that the error body `requestId` equals the logged `requestId`
    - _Requirements: 1.1, 1.3, 2.2, 2.3_
  - [x] 2.3 Frontend log endpoint
    - Create `backend/src/gateway/logController.ts` and a zod schema for `POST /api/logs`. The schema accepts at most 20 entries and uses `.strict()` with fields `event, level, message?, screen?, requestId?, appVersion?, platform?, ts?`. The server sets `source: 'FE'`. A valid `Authorization` header is used to set `sessionRef`, and an invalid one is ignored. The response is 204
    - Add the route to `backend/src/routes/index.ts` with a rate limit of 30 per minute per IP and a 20 kb body limit for this route
    - Write `backend/tests/gateway.logs.test.ts` covering a valid batch (204, entries written with `source: 'FE'`), a batch with 21 entries (400), an unknown field (400), and a rate limit hit (429)
    - _Requirements: 1.7, 2.4_
  - [x] 2.4 Wire the gateway into `createApp`
    - In `backend/src/app.ts`, add `logger?: Logger` to `AppOptions`. Default to a file sink when `LOG_ENABLED` is true, and to a memory sink in tests
    - Mount `requestContext` and `accessLog` before `helmet`. Pass the logger to `errorHandler`
    - Add `X-Request-Id` to CORS `exposedHeaders` when `CORS_ORIGINS` is set
    - In `main()`, log `server_start` and `server_stop`, run `cleanupOldLogs` at start and every 24 hours with `unref()`, and create the `LOG_DIR` folder
    - Write `backend/tests/gateway.app.test.ts`: a request rejected by the rate limiter still gets an `X-Request-Id` and a log line, and the existing suite still passes
    - _Requirements: 1.1, 1.2, 1.6, 4.3_

- [x] 3. Integration service (BE <> outside)
  - [x] 3.1 Circuit breaker
    - Create `backend/src/integration/circuitBreaker.ts` with `CircuitBreaker({ failureThreshold, openMs, now })` exposing `canCall()`, `onSuccess()`, and `onFailure()`. After the threshold it opens for `openMs`, then allows one trial call
    - Write `backend/tests/integration.breaker.test.ts` with Property 8 (after N failures no fetch is made; after `openMs` one trial call goes through)
    - _Requirements: 3.6_
  - [x] 3.2 Integration client
    - Create `backend/src/integration/integrationClient.ts` with `IntegrationClient(target, { fetch, logger, now, sleep })` and `request(url, init, { operation, idempotent, maxAttempts })`
    - Check the host against `target.allowedHosts` before any call, and throw `IntegrationBlockedError` on a mismatch. Check the breaker, and throw `IntegrationUnavailableError('circuit_open')` when it is open
    - Apply `AbortSignal.timeout(target.timeoutMs)`. Forward `X-Request-Id` from `currentRequestId()` when `forwardRequestId` is true
    - Retry only when `idempotent` is true, on network errors, timeouts, or 502/503/504, with a 200 ms times attempt delay
    - Log one `outbound_call` entry with `source: 'INTEGRATION'`, `target`, `operation`, `status` or `errorCode`, `attempts`, and `durationMs`. Never log the URL
    - Count 4xx responses as successes for the breaker
    - Write `backend/tests/integration.client.test.ts` with Property 7 (a login call that always times out is called exactly once, and a logout call is called 3 times), Property 8 (a 401 response does not count toward the breaker), and Property 10 (a URL outside `allowedHosts` never calls fetch)
    - _Requirements: 3.1, 3.3, 3.4, 3.5, 3.7_
  - [x] 3.3 BRIAM adapter
    - Create `backend/src/integration/briamAdapter.ts`. It builds an `IntegrationClient` for target `briam` with `allowedHosts` set from `BRIAM_BASE_URL`, and returns a `FetchLike` function. It maps the URL to an operation: `authenticate` is `startLogin/completeOtp` (not idempotent), `sessions?_action=logout` is `logout` (idempotent), and `users...` is `fetchDisplayName` (idempotent)
    - In `backend/src/app.ts`, pass the adapter as the `fetchImpl` argument of `HttpBriamClient` in the non-mock branch. Do not change `HttpBriamClient`
    - Write `backend/tests/integration.briamAdapter.test.ts` covering the operation mapping and the rule that login is never retried
    - _Requirements: 3.2, 3.8_

- [x] 4. Backend checkpoint
  - [x] 4.1 Run the full backend checks
    - Run `npm.cmd run typecheck`, `npm.cmd run build`, and `npm.cmd test` in `backend`. Fix any failure in the files touched by this phase. Do not weaken existing assertions
    - _Requirements: 4.1, 4.2_

- [x] 5. Frontend log client (FE tahap 1)
  - [x] 5.1 Implement `QAvolution/src/services/gateway.ts`
    - Export `newRequestId()`, which returns 16 random bytes as base64url, and `sanitizeForLog(message)`, which removes passwords, OTPs, and tokens, strips control characters, and truncates to 500 characters
    - Export `reportError({ event, message, screen, requestId }, { baseUrl, fetchImpl })`. It queues the entry in memory (maximum 50), sends it to `POST /api/logs` with `X-Request-Id`, and fails silently
    - Add `export const BACKEND_URL` to `QAvolution/src/constants/config.ts` as a new export only
    - _Requirements: 1.2, 1.7, 2.4_
  - [x] 5.2 Frontend tests
    - Write `QAvolution/src/services/__tests__/gateway.test.ts` with a fake `fetchImpl`. Cover that the queue holds at most 50 entries, that a failed send does not throw, that a secret-like value is removed, and that `newRequestId` returns a 22-character value
    - Run that test file, then run the full frontend suite and confirm the preservation test still passes
    - _Requirements: 4.1, 4.2_

- [x] 6. Final checkpoint
  - [x] 6.1 Run all checks
    - Run the backend tests and the frontend tests once more. Summarize the result for the user, including any test that could not run
    - _Requirements: 4.1_

## Task Dependency Graph
```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "3.1"] },
    { "id": 1, "tasks": ["1.3", "2.1", "5.1"] },
    { "id": 2, "tasks": ["2.2", "3.2", "5.2"] },
    { "id": 3, "tasks": ["2.3", "3.3"] },
    { "id": 4, "tasks": ["2.4"] },
    { "id": 5, "tasks": ["4.1"] },
    { "id": 6, "tasks": ["6.1"] }
  ]
}
```