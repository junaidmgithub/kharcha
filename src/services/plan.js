import { EXERCISES } from '../core/exercises.js';
import { suggestNext } from '../core/progression.js';

// Loads recent set logs once, returns a sync suggest(exerciseId) for buildSession().
export async function loadSuggest(store) {
  const logs = {};
  for (const ex of EXERCISES) {
    if (ex.kind !== 'reps') continue;
    const rows = await store.setLogs(ex.id, 12);
    logs[ex.id] = rows.map((r) => ({ session_id: r.sessionId, set_no: r.setNo, weight: r.weight, reps: r.reps }));
  }
  const byId = Object.fromEntries(EXERCISES.map((e) => [e.id, e]));
  return (id) => (byId[id] && byId[id].kind === 'reps' ? suggestNext(byId[id], logs[id]) : null);
}
