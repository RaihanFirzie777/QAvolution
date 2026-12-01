import 'reflect-metadata';
import fs from 'fs';
import path from 'path';
import { DataSource, DataSourceOptions } from 'typeorm';
import { env } from './env';
import { Session } from '../models/Session';
import { User } from '../models/User';

export interface DbSettings {
  type: 'sqlite' | 'postgres' | 'mysql';
  host: string;
  port?: number;
  username?: string;
  password?: string;
  database: string;
  /** Lokasi file sql.js; undefined = di memori (untuk tes). */
  sqlitePath?: string;
  synchronize: boolean;
}

export const SQLITE_DEFAULT_PATH = './data/qavolution.sqlite';

const fromEnv = (): DbSettings => ({
  type: env.DB_TYPE,
  host: env.DB_HOST,
  port: env.DB_PORT,
  username: env.DB_USER,
  password: env.DB_PASSWORD,
  database: env.DB_NAME,
  sqlitePath: SQLITE_DEFAULT_PATH,
  synchronize: env.DB_SYNC,
});

export function createDataSource(overrides: Partial<DbSettings> = {}): DataSource {
  const s = { ...fromEnv(), ...overrides };
  const entities = [User, Session];
  let options: DataSourceOptions;
  if (s.type === 'sqlite') {
    if (s.sqlitePath) fs.mkdirSync(path.dirname(path.resolve(s.sqlitePath)), { recursive: true });
    // sql.js: SQLite berbasis JS murni (tanpa modul native). Disimpan ke file via autoSave.
    options = {
      type: 'sqljs',
      location: s.sqlitePath,
      autoSave: Boolean(s.sqlitePath),
      useLocalForage: false,
      entities,
      synchronize: s.synchronize,
    };
  } else {
    options = {
      type: s.type,
      host: s.host,
      port: s.port ?? (s.type === 'postgres' ? 5432 : 3306),
      username: s.username,
      password: s.password,
      database: s.database,
      entities,
      synchronize: s.synchronize,
    };
  }
  return new DataSource(options);
}
