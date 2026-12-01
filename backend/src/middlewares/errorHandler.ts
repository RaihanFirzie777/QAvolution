import { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError, Errors } from '../config/errors';

export const notFoundHandler: RequestHandler = (_req, _res, next) => next(Errors.notFound());

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  let e: AppError;
  if (err instanceof AppError) {
    e = err;
  } else if (err?.type === 'entity.parse.failed') {
    e = Errors.validation('JSON tidak valid.');
  } else if (err?.type === 'entity.too.large') {
    e = new AppError(413, 'PAYLOAD_TOO_LARGE', 'Ukuran data terlalu besar.');
  } else {
    // Hanya nama galat; tanpa stack/pesan yang bisa memuat data sensitif.
    console.error(`Unhandled error: ${err?.name ?? 'Error'}`);
    e = new AppError(500, 'INTERNAL_ERROR', 'Terjadi kesalahan pada server.');
  }
  res.status(e.status).json({ error: { code: e.code, message: e.message } });
};
