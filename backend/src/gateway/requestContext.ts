import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

/** Format X-Request-Id yang diterima dari FE. Di luar itu, ID dibuat ulang. */
export const REQUEST_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

export interface RequestContextStore {
  requestId: string;
  startedAt: number;
}

const storage = new AsyncLocalStorage<RequestContextStore>();

/**
 * Mengambil X-Request-Id dari request bila formatnya valid, selain itu membuat UUID baru.
 * ID disimpan di AsyncLocalStorage (lihat currentRequestId) dan dikembalikan di header respons.
 */
export function requestContext() {
  return (req: Request, res: Response, next: NextFunction): void => {
    const incoming = req.get('X-Request-Id');
    const requestId = incoming !== undefined && REQUEST_ID_PATTERN.test(incoming) ? incoming : randomUUID();
    res.setHeader('X-Request-Id', requestId);
    storage.run({ requestId, startedAt: Date.now() }, next);
  };
}

/** ID request yang sedang berjalan, atau undefined bila dipanggil di luar konteks request. */
export function currentRequestId(): string | undefined {
  return storage.getStore()?.requestId;
}
