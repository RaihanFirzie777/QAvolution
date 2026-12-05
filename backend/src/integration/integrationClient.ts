import { currentRequestId } from '../gateway/requestContext';
import type { Logger } from '../logging/logger';
import { CircuitBreaker } from './circuitBreaker';

/** Konfigurasi satu pihak luar (mis. BRIAM). */
export interface IntegrationTarget {
  name: string;
  /** Host (tanpa port) yang boleh dihubungi. Pencocokan persis, tidak mencakup subdomain. */
  allowedHosts: string[];
  timeoutMs: number;
  /** Bila true, X-Request-Id dari request yang sedang berjalan diteruskan ke pihak luar. */
  forwardRequestId: boolean;
  breaker: { failureThreshold: number; openMs: number };
}

export interface CallOptions {
  /** Nama operasi untuk log, mis. 'startLogin'. Jangan isi dengan URL. */
  operation: string;
  /** Hanya operasi idempoten yang boleh di-retry. */
  idempotent: boolean;
  /** Default 1, atau 3 bila idempotent. Selalu 1 bila tidak idempotent. */
  maxAttempts?: number;
}

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export interface IntegrationDeps {
  fetch: FetchLike;
  logger: Logger;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
}

/** Host tujuan tidak ada di allowedHosts. Request tidak dikirim. */
export class IntegrationBlockedError extends Error {
  readonly code = 'host_blocked';

  constructor(readonly target: string) {
    super(`Host tujuan untuk ${target} tidak ada di allowlist`);
    this.name = 'IntegrationBlockedError';
  }
}

/** Panggilan ditolak atau gagal karena breaker terbuka, timeout, atau galat jaringan. */
export class IntegrationUnavailableError extends Error {
  constructor(readonly code: string) {
    super(`Integrasi tidak tersedia (${code})`);
    this.name = 'IntegrationUnavailableError';
  }
}

const RETRYABLE_STATUS = new Set([502, 503, 504]);
const DEFAULT_IDEMPOTENT_ATTEMPTS = 3;
const RETRY_BASE_MS = 200;

type Outcome = { status: number } | { errorCode: string };

/**
 * Pintu keluar tunggal ke pihak luar. Urutan kerja: cek host, cek breaker, panggil fetch
 * (dengan timeout dan retry bila idempoten), catat satu baris log, perbarui breaker.
 */
export class IntegrationClient {
  private readonly breaker: CircuitBreaker;

  constructor(
    private readonly target: IntegrationTarget,
    private readonly deps: IntegrationDeps,
  ) {
    this.breaker = new CircuitBreaker({
      failureThreshold: target.breaker.failureThreshold,
      openMs: target.breaker.openMs,
      now: deps.now,
    });
  }

  async request(url: string, init: RequestInit, opts: CallOptions): Promise<Response> {
    const started = this.deps.now();
    const elapsed = (): number => this.deps.now() - started;

    if (!this.isAllowedHost(url)) {
      this.record(opts.operation, 0, elapsed(), { errorCode: 'host_blocked' });
      throw new IntegrationBlockedError(this.target.name);
    }
    if (!this.breaker.canCall()) {
      this.record(opts.operation, 0, elapsed(), { errorCode: 'circuit_open' });
      throw new IntegrationUnavailableError('circuit_open');
    }

    const maxAttempts = opts.idempotent ? Math.max(1, opts.maxAttempts ?? DEFAULT_IDEMPOTENT_ATTEMPTS) : 1;
    let attempt = 0;

    for (;;) {
      attempt += 1;
      const canRetry = opts.idempotent && attempt < maxAttempts;

      let res: Response;
      try {
        res = await this.deps.fetch(url, this.buildInit(init));
      } catch (err) {
        this.breaker.onFailure();
        const errorCode = isTimeout(err) ? 'timeout' : 'network';
        if (canRetry) {
          await this.deps.sleep(RETRY_BASE_MS * attempt);
          continue;
        }
        this.record(opts.operation, attempt, elapsed(), { errorCode });
        throw new IntegrationUnavailableError(errorCode);
      }

      // 4xx is the caller's problem (for example, a wrong password), not the target's health.
      if (res.status >= 500) {
        this.breaker.onFailure();
      } else {
        this.breaker.onSuccess();
      }

      if (RETRYABLE_STATUS.has(res.status) && canRetry) {
        discardBody(res);
        await this.deps.sleep(RETRY_BASE_MS * attempt);
        continue;
      }

      this.record(opts.operation, attempt, elapsed(), { status: res.status });
      return res;
    }
  }

  private isAllowedHost(url: string): boolean {
    let host: string;
    try {
      host = new URL(url).hostname.toLowerCase();
    } catch {
      return false;
    }
    return this.target.allowedHosts.some((allowed) => allowed.toLowerCase() === host);
  }

  private buildInit(init: RequestInit): RequestInit {
    const headers = new Headers(init.headers);
    if (this.target.forwardRequestId) {
      const requestId = currentRequestId();
      if (requestId !== undefined) {
        headers.set('X-Request-Id', requestId);
      }
    }
    const timeout = AbortSignal.timeout(this.target.timeoutMs);
    const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
    return { ...init, headers, signal };
  }

  private record(operation: string, attempts: number, durationMs: number, outcome: Outcome): void {
    const base = {
      source: 'INTEGRATION' as const,
      event: 'outbound_call',
      requestId: currentRequestId(),
      target: this.target.name,
      operation,
      attempts,
      durationMs,
    };
    if ('status' in outcome) {
      const { status } = outcome;
      const input = { ...base, status };
      if (status >= 500) {
        this.deps.logger.error(input);
      } else if (status >= 400) {
        this.deps.logger.warn(input);
      } else {
        this.deps.logger.info(input);
      }
      return;
    }
    this.deps.logger.error({ ...base, errorCode: outcome.errorCode });
  }
}

function isTimeout(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { name?: unknown }).name === 'TimeoutError';
}

/** Membuang body respons yang tidak dipakai agar koneksi bisa dilepas. */
function discardBody(res: Response): void {
  res.body?.cancel().catch(() => undefined);
}
