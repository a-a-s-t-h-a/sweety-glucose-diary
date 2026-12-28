import pg from 'pg';
import { readFile } from 'node:fs/promises';
export function newDatabase() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required. Copy .env.example to .env.');
  return new pg.Pool({ connectionString: process.env.DATABASE_URL });
}
export async function init(db) {
  const schema = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
  if (typeof db.exec === 'function') await db.exec(schema);
  else await db.query(schema);
}
