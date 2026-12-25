// Workout state machine. Pure: (state, action, steps) -> state. No timers, no speech, no UI.
// Phases: GET_READY (10s) -> WORK (timed, or reps with a Done button) -> REST (preview of next) -> ... -> DONE
export const GET_READY_SECS = 10;
export const EXTRA_REST = 15;

export function create(steps) {
  return {
    phase: steps.length ? 'GET_READY' : 'DONE', idx: 0, remaining: GET_READY_SECS, total: GET_READY_SECS,
    paused: false, elapsed: 0, completed: [], skipped: 0
  };
}

const enterWork = (s, steps, idx) => {
  const st = steps[idx], timed = st.mode === 'time';
  return { ...s, phase: 'WORK', idx, remaining: timed ? st.secs : null, total: timed ? st.secs : null };
};
const enterRest = (s, steps, idx) => ({ ...s, phase: 'REST', idx, remaining: steps[idx].rest, total: steps[idx].rest });
const finish = (s) => ({ ...s, phase: 'DONE', remaining: null, total: null, paused: false });

// leave the current phase for the next one
function advance(s, steps) {
  if (s.phase === 'GET_READY') return enterWork(s, steps, 0);
  if (s.phase === 'WORK') {
    if (s.idx >= steps.length - 1) return finish(s);
    return steps[s.idx].rest > 0 ? enterRest(s, steps, s.idx) : enterWork(s, steps, s.idx + 1);
  }
  if (s.phase === 'REST') return enterWork(s, steps, s.idx + 1);
  return s;
}

// record a finished work step
function record(s, steps, extra = {}) {
  const st = steps[s.idx];
  const secs = st.mode === 'time' ? st.secs - (s.remaining || 0) : undefined;
  return { ...s, completed: [...s.completed, { idx: s.idx, exerciseId: st.exerciseId, setNo: st.setNo || 0, weight: st.weight || 0, reps: st.reps || 0, secs, ...extra }] };
}

export function reduce(s, a, steps) {
  if (s.phase === 'DONE') return s;
  switch (a.type) {
    case 'TICK': {
      if (s.paused) return s;
      let n = { ...s, elapsed: s.elapsed + 1 };
      if (n.remaining == null) return n; // rep-based work waits for DONE_REP
      n.remaining -= 1;
      if (n.remaining > 0) return n;
      if (n.phase === 'WORK') n = record({ ...n, remaining: 0 }, steps);
      return advance(n, steps);
    }
    case 'PAUSE': return { ...s, paused: true };
    case 'RESUME': return { ...s, paused: false };
    case 'DONE_REP': {
      if (s.phase !== 'WORK' || steps[s.idx].mode !== 'reps') return s;
      return advance(record(s, steps, { weight: a.weight ?? steps[s.idx].weight, reps: a.reps ?? steps[s.idx].reps }), steps);
    }
    case 'SKIP': {
      if (s.phase === 'WORK') return advance({ ...s, skipped: s.skipped + 1 }, steps);
      return advance(s, steps);
    }
    case 'PREV': {
      if (s.phase === 'REST') return enterWork(s, steps, s.idx);          // redo the set you just did
      if (s.phase === 'WORK') return enterWork(s, steps, Math.max(0, s.idx - 1));
      return { ...s, remaining: GET_READY_SECS, total: GET_READY_SECS };    // GET_READY: restart countdown
    }
    case 'ADD_REST': {
      if (s.phase !== 'REST') return s;
      return { ...s, remaining: s.remaining + EXTRA_REST, total: s.total + EXTRA_REST };
    }
    case 'END': return finish(s);
    default: return s;
  }
}

// Semantic events between two states. The coach turns these into speech and haptics.
export function eventsBetween(prev, next, steps) {
  const ev = [];
  if (prev.phase !== 'DONE' && next.phase === 'DONE') { ev.push({ e: 'complete' }); return ev; }
  if (next.phase === 'DONE') return ev;
  if (prev.phase !== next.phase || prev.idx !== next.idx) {
    ev.push({ e: 'enter', phase: next.phase, idx: next.idx });
    return ev;
  }
  if (next.paused !== prev.paused) return ev;
  if (next.remaining != null && prev.remaining !== next.remaining) {
    if (next.remaining >= 1 && next.remaining <= 3) ev.push({ e: 'count', n: next.remaining });
    const timedWork = next.phase === 'WORK' && next.total != null;
    if (timedWork && next.total >= 20 && next.remaining === Math.floor(next.total / 2)) ev.push({ e: 'half' });
  }
  return ev;
}

// what the screen shows during REST: the step that comes next
export const nextStep = (s, steps) => (s.phase === 'REST' ? steps[s.idx + 1] : s.phase === 'GET_READY' ? steps[0] : null);
export const currentStep = (s, steps) => (s.phase === 'WORK' ? steps[s.idx] : null);
