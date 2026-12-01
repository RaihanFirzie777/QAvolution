import 'dotenv/config';

/** Tipe kolom tanggal yang valid di sqlite (sql.js), mysql, dan postgres. */
export const dateColumnType = process.env.DB_TYPE === 'postgres' ? 'timestamptz' : 'datetime';
