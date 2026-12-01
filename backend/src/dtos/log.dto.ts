import { z } from 'zod';
import { sanitizeText } from '../logging/logEntry';

// ---- Request: POST /api/logs (galat dari FE) ----

/** Satu entri dari FE. Field di luar daftar ditolak (.strict()). Teks dibersihkan dan dipotong di sini. */
export const frontendLogEntrySchema = z
  .object({
    event: z.string().min(1).max(64),
    level: z.enum(['info', 'warn', 'error']).default('info'),
    message: z
      .string()
      .max(2000)
      .transform((s) => sanitizeText(s, 500))
      .optional(),
    screen: z.string().max(64).optional(),
    requestId: z.string().max(64).optional(),
    appVersion: z.string().max(32).optional(),
    platform: z.string().max(32).optional(),
    ts: z.iso.datetime({ offset: true }).optional(),
  })
  .strict();
export type FrontendLogEntry = z.infer<typeof frontendLogEntrySchema>;

export const frontendLogBatchSchema = z
  .object({
    entries: z.array(frontendLogEntrySchema).min(1).max(20),
  })
  .strict();
export type FrontendLogBatch = z.infer<typeof frontendLogBatchSchema>;
