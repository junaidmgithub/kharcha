import { SqlStore, MemoryStore } from './store.js';
import { isNative } from './platform.js';

const DB_NAME = 'fitcoach';
let storePromise = null;

async function nativeAdapter() {
  const { CapacitorSQLite, SQLiteConnection } = await import('@capacitor-community/sqlite');
  const sqlite = new SQLiteConnection(CapacitorSQLite);
  const consistent = (await sqlite.checkConnectionsConsistency()).result;
  const exists = (await sqlite.isConnection(DB_NAME, false)).result;
  const conn = consistent && exists
    ? await sqlite.retrieveConnection(DB_NAME, false)
    : await sqlite.createConnection(DB_NAME, false, 'no-encryption', 1, false);
  await conn.open();
  await conn.execute('PRAGMA foreign_keys = ON;', false);
  return {
    async exec(sql) { await conn.execute(sql, false); },
    async run(sql, params = []) {
      const r = await conn.run(sql, params, false);
      return { lastId: r.changes && r.changes.lastId, changes: r.changes && r.changes.changes };
    },
    async query(sql, params = []) { return (await conn.query(sql, params)).values || []; },
  };
}

export function getStore() {
  if (!storePromise) {
    storePromise = (async () => {
      if (isNative()) {
        try { return await new SqlStore(await nativeAdapter()).init(); }
        catch (e) { console.error('SQLite unavailable, using local fallback', e); }
      }
      let ls = null; try { ls = window.localStorage; } catch { /* none */ }
      return await new MemoryStore(ls).init();
    })();
  }
  return storePromise;
}
