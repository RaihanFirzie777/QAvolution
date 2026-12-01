import { RequestHandler } from 'express';
import { ZodType } from 'zod';
import { Errors } from '../config/errors';

/** Validasi req.body dengan skema zod; body diganti dengan hasil parse. */
export const validateBody =
  (schema: ZodType): RequestHandler =>
  (req, _res, next) => {
    const r = schema.safeParse(req.body);
    if (!r.success) {
      const fields = [...new Set(r.error.issues.map((i) => i.path.join('.') || 'body'))].join(', ');
      return next(Errors.validation(`periksa kolom ${fields}.`));
    }
    req.body = r.data;
    next();
  };
