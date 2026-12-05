import { type FetchLike, type IntegrationDeps, type IntegrationTarget, IntegrationClient } from './integrationClient';

export const BRIAM_TARGET_NAME = 'briam';

export type BriamOperation = 'authenticate' | 'logout' | 'userLookup' | 'other';

export interface BriamCallKind {
  operation: BriamOperation;
  /** Only idempotent operations may be retried. Login and OTP must never be retried (single-use OTP). */
  idempotent: boolean;
}

/** Maps a BRIAM (OpenAM) URL to the operation name used in logs and to its retry rule. */
export function classifyBriamUrl(url: string): BriamCallKind {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { operation: 'other', idempotent: false };
  }
  const path = parsed.pathname;
  if (path.includes('/authenticate')) {
    return { operation: 'authenticate', idempotent: false };
  }
  if (path.includes('sessions') && parsed.searchParams.get('_action') === 'logout') {
    return { operation: 'logout', idempotent: true };
  }
  if (path.includes('/users')) {
    return { operation: 'userLookup', idempotent: true };
  }
  return { operation: 'other', idempotent: false };
}

/**
 * Builds the FetchLike function that HttpBriamClient uses as its fetchImpl. Every call goes
 * through one IntegrationClient, so it gets the host allowlist, timeout, retry rule, breaker,
 * and a log line. The allowlist is the hostname of `baseUrl` only (no subdomains).
 *
 * forwardRequestId is false. BRIAM is an external identity provider that does not need our
 * internal request ID, and sending it would give the provider an extra correlation handle.
 * Switch it to true only with a concrete reason.
 */
export function createBriamFetch(baseUrl: string, deps: IntegrationDeps): FetchLike {
  const target: IntegrationTarget = {
    name: BRIAM_TARGET_NAME,
    allowedHosts: [new URL(baseUrl).hostname],
    timeoutMs: 10_000,
    forwardRequestId: false,
    breaker: { failureThreshold: 5, openMs: 30_000 },
  };
  const client = new IntegrationClient(target, deps);

  return (url, init) => {
    const { operation, idempotent } = classifyBriamUrl(url);
    return client.request(url, init ?? {}, { operation, idempotent });
  };
}
