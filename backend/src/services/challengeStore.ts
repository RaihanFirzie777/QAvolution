import { randomUUID } from 'crypto';

/**
 * Penyimpanan challenge login di memori: TTL 5 menit, sekali pakai.
 * shortcut: hanya satu proses; ganti dengan Redis/DB bila server dijalankan lebih dari satu instans.
 */
export class ChallengeStore<T> {
  private readonly items = new Map<string, { value: T; expiresAt: number }>();

  constructor(
    private readonly ttlMs = 5 * 60_000,
    private readonly now: () => number = Date.now,
  ) {}

  create(value: T): string {
    const t = this.now();
    for (const [id, item] of this.items) if (item.expiresAt <= t) this.items.delete(id);
    const id = randomUUID();
    this.items.set(id, { value, expiresAt: t + this.ttlMs });
    return id;
  }

  /** Ambil dan hapus. Undefined bila tidak ada, sudah dipakai, atau kedaluwarsa. */
  consume(id: string): T | undefined {
    const item = this.items.get(id);
    this.items.delete(id);
    if (!item || item.expiresAt <= this.now()) return undefined;
    return item.value;
  }
}
