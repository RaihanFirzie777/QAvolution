import 'dotenv/config';
import { z } from 'zod';

const bool = (def: 'true' | 'false') => z.enum(['true', 'false']).default(def).transform((v) => v === 'true');

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    JWT_SECRET: z.string({ error: 'wajib diisi' }).min(32, 'minimal 32 karakter'),
    JWT_EXPIRES_IN: z
      .string()
      .regex(/^\d+[smhd]?$/, 'format angka + s|m|h|d, mis. 8h')
      .default('8h'),
    CORS_ORIGINS: z.string().default(''),
    TRUST_PROXY: bool('false'),
    DB_TYPE: z.enum(['sqlite', 'postgres', 'mysql']).default('sqlite'),
    DB_SYNC: z.enum(['true', 'false']).optional(),
    DB_HOST: z.string().default('localhost'),
    DB_PORT: z.coerce.number().int().min(1).max(65535).optional(),
    DB_USER: z.string().optional(),
    DB_PASSWORD: z.string().optional(),
    DB_NAME: z.string().default('qavolution'),
    BRIAM_BASE_URL: z.string().url().default('https://am.bri.co.id/openam'),
    BRIAM_REALM: z.string().min(1).default('root'),
    BRIAM_MOCK: bool('false'),
  })
  .superRefine((v, ctx) => {
    if (v.DB_TYPE !== 'sqlite' && !v.DB_USER) {
      ctx.addIssue({ code: 'custom', path: ['DB_USER'], message: 'wajib diisi untuk postgres/mysql' });
    }
  })
  .transform((v) => {
    const unit = v.JWT_EXPIRES_IN.slice(-1);
    const n = parseInt(v.JWT_EXPIRES_IN, 10);
    const mult = unit === 'm' ? 60 : unit === 'h' ? 3600 : unit === 'd' ? 86400 : 1;
    return {
      ...v,
      BRIAM_BASE_URL: v.BRIAM_BASE_URL.replace(/\/+$/, ''),
      CORS_ORIGINS: v.CORS_ORIGINS.split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      JWT_EXPIRES_IN_SECONDS: n * mult,
      DB_SYNC: v.DB_SYNC !== undefined ? v.DB_SYNC === 'true' : v.DB_TYPE === 'sqlite' && v.NODE_ENV === 'development',
    };
  });

export type Env = z.infer<typeof schema>;

/** Validasi variabel lingkungan. Nilai kosong dianggap tidak diisi. Pesan galat tidak memuat nilai. */
export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const cleaned: Record<string, string> = {};
  for (const [k, v] of Object.entries(source)) if (v !== undefined && v !== '') cleaned[k] = v;
  const result = schema.safeParse(cleaned);
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  - ${i.path.join('.') || '(env)'}: ${i.message}`);
    throw new Error(`Konfigurasi environment tidak valid:\n${lines.join('\n')}`);
  }
  return result.data;
}

function load(): Env {
  try {
    return parseEnv(process.env);
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
}

export const env: Env = load();
