import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { SqlStore, MemoryStore, getSettings, saveSettings, DEFAULT_SETTINGS } from '../src/services/store.js';

function sqlAdapter() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  return {
    async exec(sql) { db.exec(sql); },
    async run(sql, p = []) { const r = db.prepare(sql).run(...p); return { lastId: Number(r.lastInsertRowid), changes: Number(r.changes) }; },
    async query(sql, p = []) { return db.prepare(sql).all(...p).map((r) => ({ ...r })); },
  };
}
const makers = {
  sql: async () => new SqlStore(sqlAdapter()).init(),
  memory: async () => new MemoryStore(null).init(),
};

for (const [name, make] of Object.entries(makers)) {
  test(`${name}: kv roundtrip and defaults`, async () => {
    const s = await make();
    assert.equal(await s.getKv('x', 5), 5);
    await s.setKv('x', { a: [1, 2] }); await s.setKv('x', { a: [3] });
    assert.deepEqual(await s.getKv('x'), { a: [3] });
    assert.deepEqual(await getSettings(s), DEFAULT_SETTINGS);
    await saveSettings(s, { ...DEFAULT_SETTINGS, voice: false });
    assert.equal((await getSettings(s)).voice, false);
  });

  test(`${name}: weight log is one row per day, sorted`, async () => {
    const s = await make();
    await s.logWeight('2026-12-03', 80); await s.logWeight('2026-12-01', 81); await s.logWeight('2026-12-03', 79.5);
    assert.deepEqual(await s.weights(), [{ day: '2026-12-01', kg: 81 }, { day: '2026-12-03', kg: 79.5 }]);
    await s.deleteWeight('2026-12-01');
    assert.equal((await s.weights()).length, 1);
  });

  test(`${name}: sessions, days, set logs newest first`, async () => {
    const s = await make();
    const base = { started: 1, secs: 600, mode: 'gain', title: 'Push', kcal: 120, stepsDone: 5, stepsTotal: 6 };
    const id1 = await s.addSession({ ...base, day: '2026-12-01' }, [
      { exerciseId: 'bench_press', setNo: 1, weight: 40, reps: 8 }, { exerciseId: 'bench_press', setNo: 2, weight: 40, reps: 7 }]);
    const id2 = await s.addSession({ ...base, day: '2026-12-01' }, [{ exerciseId: 'plank', setNo: 1, secs: 45 }]);
    await s.addSession({ ...base, day: '2026-12-04' }, [{ exerciseId: 'bench_press', setNo: 1, weight: 42.5, reps: 6 }]);
    assert.ok(id2 > id1);
    assert.equal(await s.countSessions(), 3);
    assert.deepEqual(await s.sessionDays(), [{ day: '2026-12-01', n: 2 }, { day: '2026-12-04', n: 1 }]);
    const logs = await s.setLogs('bench_press');
    assert.equal(logs.length, 3);
    assert.equal(logs[0].weight, 42.5);
    assert.equal(logs[2].setNo, 1);
    assert.equal((await s.setLogs('plank'))[0].secs, 45);
    assert.equal((await s.sessions())[0].day, '2026-12-04');
    assert.equal((await s.sessions(1)).length, 1);
  });

  test(`${name}: photos and wipe`, async () => {
    const s = await make();
    const a = await s.addPhoto('2026-12-01', 'photos/a.jpg', 'front');
    await s.addPhoto('2026-12-09', 'photos/b.jpg');
    assert.equal((await s.photos())[0].path, 'photos/b.jpg');
    await s.deletePhoto(a);
    assert.equal((await s.photos()).length, 1);
    await s.setKv('k', 1); await s.logWeight('2026-12-01', 70);
    await s.wipe();
    assert.equal(await s.getKv('k'), null);
    assert.equal((await s.weights()).length, 0);
    assert.equal((await s.photos()).length, 0);
  });
}

test('memory store persists through a storage object', async () => {
  const box = {}; const ls = { getItem: (k) => box[k] ?? null, setItem: (k, v) => { box[k] = v; } };
  const a = await new MemoryStore(ls).init(); await a.setKv('p', { age: 30 }); await a.logWeight('2026-12-01', 70);
  const b = await new MemoryStore(ls).init();
  assert.deepEqual(await b.getKv('p'), { age: 30 });
  assert.equal((await b.weights())[0].kg, 70);
});
