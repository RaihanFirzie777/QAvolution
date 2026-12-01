import express from 'express';
import * as fc from 'fast-check';
import request from 'supertest';
import { currentRequestId, requestContext, REQUEST_ID_PATTERN } from '../src/gateway/requestContext';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** App kecil: middleware + rute yang membaca ID sebelum dan sesudah await. */
function buildApp() {
  const app = express();
  app.use(requestContext());
  app.get('/echo', async (_req, res) => {
    const before = currentRequestId();
    await new Promise<void>((resolve) => setImmediate(resolve));
    await Promise.resolve();
    res.json({ before, after: currentRequestId() });
  });
  return app;
}

const validIdArb = fc.stringMatching(/^[A-Za-z0-9_-]{8,64}$/);

// Header yang tidak cocok dengan pola. Dibatasi ke ASCII tercetak tanpa spasi di ujung,
// karena Node memangkas spasi di ujung nilai header sebelum middleware membacanya.
const invalidIdArb = fc
  .string({ unit: 'grapheme-ascii', minLength: 1, maxLength: 80 })
  .filter((s) => s === s.trim() && !REQUEST_ID_PATTERN.test(s));

describe('Property 5: requestId (gateway.requestContext)', () => {
  // Feature: phase5-api-gateway, Property 5: a valid X-Request-Id is reused unchanged, an invalid or missing one is replaced with a new ID, the response header matches, and currentRequestId() inside an async callback returns the same ID
  it('reuses valid IDs, replaces invalid or missing IDs, and keeps the ID across async boundaries', async () => {
    const app = buildApp();
    const headerArb = fc.oneof(
      validIdArb.map((id) => ({ kind: 'valid' as const, header: id })),
      invalidIdArb.map((header) => ({ kind: 'invalid' as const, header })),
      fc.constant({ kind: 'missing' as const, header: undefined }),
    );

    await fc.assert(
      fc.asyncProperty(headerArb, async ({ kind, header }) => {
        const req = request(app).get('/echo');
        if (header !== undefined) req.set('X-Request-Id', header);
        const res = await req;

        expect(res.status).toBe(200);
        const responseId = res.headers['x-request-id'];
        expect(typeof responseId).toBe('string');

        // Respons dan konteks async memakai ID yang sama.
        expect(res.body.before).toBe(responseId);
        expect(res.body.after).toBe(responseId);

        if (kind === 'valid') {
          expect(responseId).toBe(header);
        } else {
          expect(responseId).not.toBe(header);
          expect(responseId).toMatch(UUID_PATTERN);
        }
      }),
      { numRuns: 100 },
    );
  });

  it('returns undefined from currentRequestId() outside a request context', () => {
    expect(currentRequestId()).toBeUndefined();
  });
});
