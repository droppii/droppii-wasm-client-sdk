// Runs the database API on the real sql.js engine, in memory. Only the storage
// port (IndexedDB behind absurd-sql, which needs a Web Worker) is replaced.
import { readFileSync } from 'fs';
import { join } from 'path';
import initSqlJs, { Database, SqlValue } from '@jlongster/sql.js';

let current: Database | undefined;

jest.mock('@/api/database/instance', () => ({
  getInstance: () => Promise.resolve(current),
  resetInstance: () => Promise.resolve(),
}));

export type Row = Record<string, SqlValue>;

export async function openDatabase(): Promise<Database> {
  const SQL = await initSqlJs({
    wasmBinary: readFileSync(join(__dirname, '../../assets/sql-wasm.wasm')),
  } as never);
  current = new SQL.Database();
  return current;
}

export function closeDatabase() {
  current?.close();
  current = undefined;
}

export function rows(db: Database, table: string): Row[] {
  const [result] = db.exec(`SELECT * FROM '${table}'`);
  if (!result) {
    return [];
  }
  return result.values.map(
    value =>
      Object.fromEntries(result.columns.map((c, i) => [c, value[i]])) as Row
  );
}

export function columns(db: Database, table: string): string[] {
  const [result] = db.exec(`PRAGMA table_info('${table}')`);
  return result.values.map(value => value[1] as string);
}
