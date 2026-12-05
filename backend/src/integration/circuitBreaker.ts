export interface CircuitBreakerOptions {
  /** Jumlah kegagalan beruntun yang membuka breaker. */
  failureThreshold: number;
  /** Lama breaker terbuka (ms) sebelum satu panggilan percobaan dilepas. */
  openMs: number;
  /** Sumber waktu dalam ms. Disuntik agar tes dapat memakai jam palsu. */
  now: () => number;
}

/**
 * Circuit breaker per target integrasi.
 *
 * Usage: panggil `canCall()` sebelum request. Bila `true`, lakukan request lalu
 * laporkan hasilnya dengan `onSuccess()` atau `onFailure()`.
 */
export class CircuitBreaker {
  private failures = 0;
  private open = false;
  private openedAt = 0;

  constructor(private readonly options: CircuitBreakerOptions) {}

  canCall(): boolean {
    if (!this.open) {
      return true;
    }
    const now = this.options.now();
    if (now - this.openedAt >= this.options.openMs) {
      // Lepas satu panggilan percobaan. Jendela buka dimulai ulang, sehingga
      // panggilan lain ditolak sampai percobaan ini selesai atau openMs berlalu lagi.
      this.openedAt = now;
      return true;
    }
    return false;
  }

  onSuccess(): void {
    this.failures = 0;
    this.open = false;
  }

  onFailure(): void {
    this.failures += 1;
    if (this.open || this.failures >= this.options.failureThreshold) {
      this.open = true;
      this.openedAt = this.options.now();
    }
  }
}
