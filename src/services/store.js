// Storage layer. SqlStore runs on any {exec, run, query} adapter (native SQLite or node:sqlite in tests).
// MemoryStore keeps the same API on a plain object (optionally mirrored to localStorage) for web preview.

export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS weight_log (day TEXT PRIMARY KEY, kg REAL NOT NULL, ts INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS sessions (id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT NOT NULL, started INTEGER NOT NULL,
     secs INTEGER NOT NULL, mode TEXT NOT NULL, title TEXT NOT NULL, kcal INTEGER NOT NULL, steps_done INTEGER NOT NULL, steps_total INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS set_log (id INTEGER PRIMARY KEY AUTOINCREMENT, session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
     exercise_id TEXT NOT NULL, set_no INTEGER NOT NULL, weight REAL, reps INTEGER, secs INTEGER, day TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_set_ex ON set_log (exercise_id, id DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_sess_day ON sessions (day)`,
  `CREATE TABLE IF NOT EXISTS photos (id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT NOT NULL, path TEXT NOT NULL, note TEXT)`,
];

const j = (v) => JSON.stringify(v);

export class SqlStore {
  constructor(adapter) { this.db = adapter; }
  async init() { for (const s of SCHEMA) await this.db.exec(s); return this; }

  async getKv(k, fallback = null) {
    const r = await this.db.query('SELECT v FROM kv WHERE k = ?', [k]);
    if (!r.length) return fallback;
    try { return JSON.parse(r[0].v); } catch { return fallback; }
  }
  async setKv(k, v) { await this.db.run('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', [k, j(v)]); }

  async logWeight(day, kg) {
    await this.db.run('INSERT INTO weight_log (day, kg, ts) VALUES (?, ?, ?) ON CONFLICT(day) DO UPDATE SET kg = excluded.kg, ts = excluded.ts', [day, kg, Date.now()]);
  }
  async weights() { return (await this.db.query('SELECT day, kg FROM weight_log ORDER BY day ASC')).map((r) => ({ day: r.day, kg: r.kg })); }
  async deleteWeight(day) { await this.db.run('DELETE FROM weight_log WHERE day = ?', [day]); }

  async addSession(s, sets = []) {
    const res = await this.db.run(
      'INSERT INTO sessions (day, started, secs, mode, title, kcal, steps_done, steps_total) VALUES (?,?,?,?,?,?,?,?)',
      [s.day, s.started, s.secs, s.mode, s.title, s.kcal, s.stepsDone, s.stepsTotal]);
    const id = res.lastId;
    for (const x of sets) {
      await this.db.run('INSERT INTO set_log (session_id, exercise_id, set_no, weight, reps, secs, day) VALUES (?,?,?,?,?,?,?)',
        [id, x.exerciseId, x.setNo, x.weight ?? null, x.reps ?? null, x.secs ?? null, s.day]);
    }
    return id;
  }
  async sessions(limit = 50) {
    return (await this.db.query('SELECT * FROM sessions ORDER BY id DESC LIMIT ?', [limit])).map((r) => ({
      id: r.id, day: r.day, started: r.started, secs: r.secs, mode: r.mode, title: r.title, kcal: r.kcal, stepsDone: r.steps_done, stepsTotal: r.steps_total }));
  }
  async sessionDays() { return (await this.db.query('SELECT day, COUNT(*) AS n FROM sessions GROUP BY day ORDER BY day')).map((r) => ({ day: r.day, n: r.n })); }
  async countSessions() { return (await this.db.query('SELECT COUNT(*) AS n FROM sessions'))[0].n; }
  // newest first: [{weight, reps, secs, setNo, day, sessionId}]
  async setLogs(exerciseId, limit = 12) {
    return (await this.db.query('SELECT * FROM set_log WHERE exercise_id = ? ORDER BY id DESC LIMIT ?', [exerciseId, limit])).map((r) => ({
      sessionId: r.session_id, setNo: r.set_no, weight: r.weight, reps: r.reps, secs: r.secs, day: r.day }));
  }

  async addPhoto(day, path, note = '') { return (await this.db.run('INSERT INTO photos (day, path, note) VALUES (?,?,?)', [day, path, note])).lastId; }
  async photos() { return await this.db.query('SELECT id, day, path, note FROM photos ORDER BY day DESC, id DESC'); }
  async deletePhoto(id) { await this.db.run('DELETE FROM photos WHERE id = ?', [id]); }

  async wipe() {
    for (const t of ['set_log', 'sessions', 'weight_log', 'photos', 'kv']) await this.db.run(`DELETE FROM ${t}`);
  }
}

const EMPTY = () => ({ kv: {}, weights: {}, sessions: [], sets: [], photos: [], seq: { s: 0, p: 0, l: 0 } });

export class MemoryStore {
  constructor(storage = null, key = 'fitcoach-mem') { this.ls = storage; this.key = key; this.d = EMPTY(); }
  async init() {
    try { const raw = this.ls && this.ls.getItem(this.key); if (raw) this.d = { ...EMPTY(), ...JSON.parse(raw) }; } catch { /* start empty */ }
    return this;
  }
  _save() { try { this.ls && this.ls.setItem(this.key, JSON.stringify(this.d)); } catch { /* quota */ } }

  async getKv(k, fallback = null) { return k in this.d.kv ? JSON.parse(JSON.stringify(this.d.kv[k])) : fallback; }
  async setKv(k, v) { this.d.kv[k] = JSON.parse(j(v)); this._save(); }

  async logWeight(day, kg) { this.d.weights[day] = kg; this._save(); }
  async weights() { return Object.keys(this.d.weights).sort().map((day) => ({ day, kg: this.d.weights[day] })); }
  async deleteWeight(day) { delete this.d.weights[day]; this._save(); }

  async addSession(s, sets = []) {
    const id = ++this.d.seq.s;
    this.d.sessions.push({ id, day: s.day, started: s.started, secs: s.secs, mode: s.mode, title: s.title, kcal: s.kcal, stepsDone: s.stepsDone, stepsTotal: s.stepsTotal });
    for (const x of sets) this.d.sets.push({ id: ++this.d.seq.l, sessionId: id, exerciseId: x.exerciseId, setNo: x.setNo, weight: x.weight ?? null, reps: x.reps ?? null, secs: x.secs ?? null, day: s.day });
    this._save();
    return id;
  }
  async sessions(limit = 50) { return [...this.d.sessions].reverse().slice(0, limit); }
  async sessionDays() {
    const m = {}; for (const s of this.d.sessions) m[s.day] = (m[s.day] || 0) + 1;
    return Object.keys(m).sort().map((day) => ({ day, n: m[day] }));
  }
  async countSessions() { return this.d.sessions.length; }
  async setLogs(exerciseId, limit = 12) {
    return this.d.sets.filter((x) => x.exerciseId === exerciseId).reverse().slice(0, limit)
      .map((x) => ({ sessionId: x.sessionId, setNo: x.setNo, weight: x.weight, reps: x.reps, secs: x.secs, day: x.day }));
  }

  async addPhoto(day, path, note = '') { const id = ++this.d.seq.p; this.d.photos.push({ id, day, path, note }); this._save(); return id; }
  async photos() { return [...this.d.photos].sort((a, b) => (a.day === b.day ? b.id - a.id : a.day < b.day ? 1 : -1)); }
  async deletePhoto(id) { this.d.photos = this.d.photos.filter((p) => p.id !== id); this._save(); }

  async wipe() { this.d = EMPTY(); this._save(); }
}

// Convenience helpers shared by both stores.
export const PROFILE_KEY = 'profile';
export const SETTINGS_KEY = 'settings';
export const DEFAULT_SETTINGS = {
  voice: true, haptics: true, tone: 'encouraging', rate: 1, pitch: 1,
  reminders: { enabled: false, days: [2, 4, 6], time: '07:00' },
};
export async function getSettings(store) { return { ...DEFAULT_SETTINGS, ...(await store.getKv(SETTINGS_KEY, {})) }; }
export async function saveSettings(store, s) { await store.setKv(SETTINGS_KEY, s); }
