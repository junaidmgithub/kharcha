import test from 'node:test';
import assert from 'node:assert/strict';
import { bmr, targets, modeFor, validateProfile, bmi } from '../src/core/nutrition.js';
import { EXERCISES, BY_ID, ANIM_KEYS } from '../src/core/exercises.js';
import { buildSession, CIRCUIT } from '../src/core/plans.js';
import { create, reduce, eventsBetween, nextStep, GET_READY_SECS } from '../src/core/machine.js';
import { react } from '../src/core/coach.js';
import { suggestNext } from '../src/core/progression.js';
import { streaks, monthGrid, thisWeekCount, weightProgress } from '../src/core/stats.js';
import { addDays, diffDays, dayKey, fmtClock } from '../src/core/dates.js';

const male = { sex: 'male', age: 30, heightCm: 180, weightKg: 80, targetKg: 72, equipment: 'bodyweight', daysPerWeek: 4 };
const female = { sex: 'female', age: 25, heightCm: 165, weightKg: 60, targetKg: 64, equipment: 'dumbbell', daysPerWeek: 3 };

test('BMR matches Mifflin-St Jeor', () => {
  assert.equal(bmr(male), 1780);
  assert.equal(bmr(female), 1345.25);
  assert.equal(bmr({ ...male, sex: 'other' }), 1780 - 5 - 78);
  assert.equal(Math.round(bmi(80, 180) * 10) / 10, 24.7);
});
test('targets: lose mode has a deficit, gain mode a surplus, protein is sane', () => {
  const l = targets(male), g = targets(female);
  assert.equal(l.mode, 'lose'); assert.equal(g.mode, 'gain');
  assert.equal(l.tdee, Math.round(1780 * 1.45));
  assert.ok(l.kcal < l.tdee && l.kcal >= 1500);
  assert.ok(g.kcal > g.tdee);
  assert.equal(l.proteinG, 160); assert.equal(g.proteinG, 108);
  assert.equal(l.weeksToGoal, 16); assert.equal(g.weeksToGoal, 16);
});
test('targets: never below a safe floor', () => {
  const t = targets({ ...female, weightKg: 48, targetKg: 40, daysPerWeek: 2 });
  assert.ok(t.kcal >= 1200); assert.ok(t.lowBmiWarning);
});
test('modeFor and validation', () => {
  assert.equal(modeFor({ weightKg: 70, targetKg: 70 }), 'gain');
  assert.equal(modeFor({ weightKg: 70, targetKg: 69.7 }), 'gain');
  assert.equal(modeFor({ weightKg: 70, targetKg: 68 }), 'lose');
  assert.deepEqual(validateProfile(male), {});
  const bad = validateProfile({ ...male, age: 5, heightCm: 50, equipment: 'x' });
  assert.ok(bad.age && bad.heightCm && bad.equipment);
});

test('every exercise has an animation key, cue and valid fields', () => {
  for (const e of EXERCISES) {
    assert.ok(e.anim && e.cue && e.name, e.id);
    assert.ok(['time', 'reps'].includes(e.kind));
    if (e.loaded) assert.ok(e.startKg > 0 && e.step > 0, e.id);
  }
  assert.equal(new Set(EXERCISES.map((e) => e.id)).size, EXERCISES.length);
  assert.ok(ANIM_KEYS.length >= 12);
});
test('every template references real exercises for every equipment/mode/day', () => {
  for (const equipment of ['bodyweight', 'dumbbell', 'gym']) for (const mode of ['lose', 'gain']) for (const i of [0, 1]) {
    const s = buildSession({ mode, equipment, weightKg: 70 }, i);
    assert.ok(s.steps.length > 8, `${equipment}/${mode}`);
    for (const st of s.steps) {
      const ex = BY_ID[st.exerciseId];
      assert.ok(ex, st.exerciseId);
      assert.ok(equipment === 'gym' || ex.equip === 'bodyweight' || ex.equip === equipment, `${equipment} can't use ${ex.id}`);
    }
    assert.equal(s.steps[s.steps.length - 1].rest, 0);
  }
});
test('lose mode: HIIT circuit, 30-45s rest, time-based', () => {
  const s = buildSession({ mode: 'lose', equipment: 'bodyweight', weightKg: 80 });
  assert.equal(s.steps.length, 6 * CIRCUIT.rounds);
  assert.ok(s.steps.every((x) => x.mode === 'time' && x.secs === 40));
  const rests = new Set(s.steps.slice(0, -1).map((x) => x.rest));
  assert.deepEqual([...rests].sort(), [30, 45]);
  assert.ok(s.estKcal > 100 && s.estMinutes >= 18 && s.estMinutes <= 30, `${s.estKcal} kcal ${s.estMinutes} min`);
});
test('gain mode: rep-based, 60-90s rest, sets, starts light', () => {
  const s = buildSession({ mode: 'gain', equipment: 'gym', weightKg: 75 });
  assert.ok(s.steps.some((x) => x.mode === 'reps'));
  for (const x of s.steps.slice(0, -1)) assert.ok(x.rest === 60 || x.rest === 90, String(x.rest));
  const bench = s.steps.filter((x) => x.exerciseId === 'bench_press');
  assert.equal(bench.length, 4); assert.equal(bench[0].weight, 20); assert.equal(bench[0].reps, 8);
  assert.equal(buildSession({ mode: 'gain', equipment: 'gym', weightKg: 75 }, 1).ab, 1);
  assert.equal(buildSession({ mode: 'gain', equipment: 'gym', weightKg: 75 }, 2).ab, 0);
});
test('gain mode uses the overload suggestion', () => {
  const sug = (id) => (id === 'bench_press' ? { weight: 22.5, reps: 8, reason: 'Add 2.5 kg.' } : null);
  const s = buildSession({ mode: 'gain', equipment: 'gym', weightKg: 75 }, 0, sug);
  const first = s.steps.find((x) => x.exerciseId === 'bench_press');
  assert.equal(first.weight, 22.5); assert.equal(first.hint, 'Add 2.5 kg.');
});

// ---- state machine ----
const mini = () => [
  { i: 0, exerciseId: 'squats', mode: 'time', secs: 6, rest: 4 },
  { i: 1, exerciseId: 'push_ups', mode: 'reps', reps: 10, weight: 0, setNo: 1, sets: 1, rest: 0 }
];
const run = (steps, actions, s = create(steps)) => {
  const states = [s];
  for (const a of actions) { s = reduce(s, a, steps); states.push(s); }
  return states;
};
const tick = (n) => Array.from({ length: n }, () => ({ type: 'TICK' }));

test('machine: full flow GET_READY -> WORK -> REST -> WORK(reps) -> DONE', () => {
  const steps = mini();
  let s = create(steps);
  assert.equal(s.phase, 'GET_READY'); assert.equal(s.remaining, GET_READY_SECS);
  for (const a of tick(10)) s = reduce(s, a, steps);
  assert.equal(s.phase, 'WORK'); assert.equal(s.idx, 0); assert.equal(s.remaining, 6);
  for (const a of tick(6)) s = reduce(s, a, steps);
  assert.equal(s.phase, 'REST'); assert.equal(s.remaining, 4);
  assert.equal(nextStep(s, steps).exerciseId, 'push_ups');
  for (const a of tick(4)) s = reduce(s, a, steps);
  assert.equal(s.phase, 'WORK'); assert.equal(s.idx, 1); assert.equal(s.remaining, null);
  for (const a of tick(50)) s = reduce(s, a, steps);
  assert.equal(s.phase, 'WORK', 'rep-based work never times out');
  s = reduce(s, { type: 'DONE_REP', weight: 0, reps: 12 }, steps);
  assert.equal(s.phase, 'DONE');
  assert.equal(s.completed.length, 2);
  assert.equal(s.completed[1].reps, 12);
  assert.equal(s.completed[0].secs, 6);
});
test('machine: pause stops the clock, resume continues', () => {
  const steps = mini();
  let s = reduce(create(steps), { type: 'PAUSE' }, steps);
  const e0 = s.elapsed;
  for (const a of tick(5)) s = reduce(s, a, steps);
  assert.equal(s.remaining, 10); assert.equal(s.elapsed, e0);
  s = reduce(s, { type: 'RESUME' }, steps); s = reduce(s, { type: 'TICK' }, steps);
  assert.equal(s.remaining, 9);
});
test('machine: skip, previous and +15s rest', () => {
  const steps = mini();
  let s = reduce(create(steps), { type: 'SKIP' }, steps);
  assert.equal(s.phase, 'WORK');
  s = reduce(s, { type: 'SKIP' }, steps);                     // skip the work step -> REST
  assert.equal(s.phase, 'REST'); assert.equal(s.skipped, 1); assert.equal(s.completed.length, 0);
  s = reduce(s, { type: 'ADD_REST' }, steps);
  assert.equal(s.remaining, 19); assert.equal(s.total, 19);
  s = reduce(s, { type: 'PREV' }, steps);                     // back to redo the set
  assert.equal(s.phase, 'WORK'); assert.equal(s.idx, 0);
  s = reduce(s, { type: 'SKIP' }, steps); s = reduce(s, { type: 'SKIP' }, steps);
  assert.equal(s.idx, 1);
  s = reduce(s, { type: 'PREV' }, steps);
  assert.equal(s.idx, 0); assert.equal(s.phase, 'WORK');
  assert.equal(reduce(create(steps), { type: 'ADD_REST' }, steps).remaining, 10, 'ADD_REST only works in REST');
});
test('machine: skipping the last set finishes; END finishes; DONE is final', () => {
  const steps = mini();
  let s = create(steps);
  s = reduce(s, { type: 'SKIP' }, steps); s = reduce(s, { type: 'SKIP' }, steps); s = reduce(s, { type: 'SKIP' }, steps); s = reduce(s, { type: 'SKIP' }, steps);
  assert.equal(s.phase, 'DONE');
  assert.equal(reduce(s, { type: 'TICK' }, steps), s);
  assert.equal(reduce(create(steps), { type: 'END' }, steps).phase, 'DONE');
  assert.equal(create([]).phase, 'DONE');
});
test('machine: a step with no rest goes straight to the next work step', () => {
  const steps = [{ i: 0, exerciseId: 'plank', mode: 'time', secs: 2, rest: 0 }, { i: 1, exerciseId: 'plank', mode: 'time', secs: 2, rest: 0 }];
  let s = reduce(create(steps), { type: 'SKIP' }, steps);
  for (const a of tick(2)) s = reduce(s, a, steps);
  assert.equal(s.phase, 'WORK'); assert.equal(s.idx, 1);
});

test('events: 3-2-1 in GET_READY, halfway in long work, complete at the end', () => {
  const steps = [{ i: 0, exerciseId: 'squats', mode: 'time', secs: 20, rest: 0 }];
  let s = create(steps); const seen = [];
  for (let i = 0; i < 40 && s.phase !== 'DONE'; i++) {
    const n = reduce(s, { type: 'TICK' }, steps);
    for (const e of eventsBetween(s, n, steps)) seen.push(e.e + (e.n || e.phase || ''));
    s = n;
  }
  assert.deepEqual(seen, ['count3', 'count2', 'count1', 'enterWORK', 'half', 'count3', 'count2', 'count1', 'complete']);
});
test('events: rest announces next exercise and counts down; paused emits nothing', () => {
  const steps = [{ i: 0, exerciseId: 'squats', mode: 'time', secs: 3, rest: 5 }, { i: 1, exerciseId: 'push_ups', mode: 'reps', reps: 8, weight: 0, sets: 1, setNo: 1, rest: 0 }];
  let s = reduce(create(steps), { type: 'SKIP' }, steps);
  const ev = [];
  for (let i = 0; i < 8; i++) { const n = reduce(s, { type: 'TICK' }, steps); ev.push(...eventsBetween(s, n, steps).map((e) => e.e + (e.phase || e.n || ''))); s = n; }
  assert.ok(ev.includes('enterREST')); assert.ok(ev.includes('count3'));
  const p = reduce(s, { type: 'PAUSE' }, steps);
  assert.deepEqual(eventsBetween(s, p, steps), []);
});

// ---- coach ----
test('coach: rest speaks next exercise with its form cue, per tone', () => {
  const steps = [{ i: 0, exerciseId: 'push_ups', mode: 'time', secs: 40, rest: 30 }, { i: 1, exerciseId: 'squats', mode: 'time', secs: 40, rest: 0 }];
  const ev = { e: 'enter', phase: 'REST', idx: 0 }, st = { idx: 0 };
  const enc = react(ev, st, steps, { tone: 'encouraging' })[0];
  assert.match(enc.speak, /Squats\. Keep your chest up and push your knees out\./);
  assert.match(enc.speak, /^(Next up|Coming up): Squats/);
  assert.equal(react(ev, st, steps, { tone: 'direct' })[0].speak, 'Next: Squats. Keep your chest up and push your knees out.');
  assert.equal(react(ev, st, steps, { tone: 'minimal' })[0].speak, 'Squats.');
  assert.equal(enc.haptic, 'soft');
});
test('coach: countdown, halfway, go, complete; voice and haptic toggles', () => {
  const steps = [{ i: 0, exerciseId: 'plank', mode: 'time', secs: 40, rest: 0 }];
  const s = { idx: 0 };
  assert.deepEqual(react({ e: 'count', n: 2 }, s, steps, { tone: 'minimal' }), [{ speak: '2', haptic: 'tick' }]);
  assert.equal(react({ e: 'half' }, s, steps, { tone: 'direct' })[0].speak, 'Halfway.');
  assert.equal(react({ e: 'half' }, s, steps, { tone: 'minimal' })[0].speak, '');
  assert.equal(react({ e: 'enter', phase: 'WORK', idx: 0 }, s, steps, { tone: 'direct' })[0].haptic, 'go');
  assert.equal(react({ e: 'complete' }, s, steps, { tone: 'direct' })[0].haptic, 'done');
  const off = react({ e: 'count', n: 3 }, s, steps, { tone: 'direct', voice: false, haptics: false })[0];
  assert.deepEqual(off, { speak: '', haptic: '' });
});
test('coach: reps and weight are spoken; rest between sets of the same exercise is short', () => {
  const steps = [
    { i: 0, exerciseId: 'bench_press', mode: 'reps', reps: 8, weight: 22.5, setNo: 1, sets: 2, rest: 90 },
    { i: 1, exerciseId: 'bench_press', mode: 'reps', reps: 8, weight: 22.5, setNo: 2, sets: 2, rest: 0 }
  ];
  assert.match(react({ e: 'enter', phase: 'WORK', idx: 0 }, { idx: 0 }, steps, { tone: 'direct' })[0].speak, /Set 1 of 2\. 8 reps, 22\.5 kilos\./);
  assert.match(react({ e: 'enter', phase: 'REST', idx: 0 }, { idx: 0 }, steps, { tone: 'direct' })[0].speak, /^Rest\./);
});

// ---- progression ----
const BENCH = BY_ID.bench_press, SQUAT = BY_ID.squats;
test('progression: first time uses the starting weight and lowest reps', () => {
  assert.deepEqual(suggestNext(BENCH, []), { weight: 20, reps: 8, reason: '', fresh: true });
  assert.equal(suggestNext(SQUAT, []).weight, 0);
});
test('progression: top of the range on every set adds weight and resets reps', () => {
  const logs = [1, 2, 3].map((n) => ({ session_id: 7, set_no: n, weight: 40, reps: 12 }));
  const s = suggestNext(BENCH, logs);
  assert.equal(s.weight, 42.5); assert.equal(s.reps, 8); assert.match(s.reason, /Add 2\.5 kg/);
});
test('progression: otherwise hold the weight and add a rep', () => {
  const logs = [{ session_id: 3, weight: 40, reps: 10 }, { session_id: 3, weight: 40, reps: 9 }, { session_id: 3, weight: 40, reps: 9 }];
  const s = suggestNext(BENCH, logs);
  assert.equal(s.weight, 40); assert.equal(s.reps, 11);
});
test('progression: uses only the latest session; a very bad session holds the weight', () => {
  const logs = [{ session_id: 1, weight: 40, reps: 12 }, { session_id: 1, weight: 40, reps: 12 }, { session_id: 2, weight: 45, reps: 4 }, { session_id: 2, weight: 45, reps: 5 }];
  const s = suggestNext(BENCH, logs);
  assert.equal(s.weight, 45); assert.equal(s.reps, 8); assert.match(s.reason, /tough/);
});
test('progression: bodyweight moves rep targets, not weight', () => {
  const s = suggestNext(SQUAT, [{ session_id: 1, weight: 0, reps: 14 }, { session_id: 1, weight: 0, reps: 12 }]);
  assert.equal(s.weight, 0); assert.equal(s.reps, 15);
  const top = suggestNext(SQUAT, [{ session_id: 1, weight: 0, reps: 20 }, { session_id: 1, weight: 0, reps: 20 }]);
  assert.match(top.reason, /harder variation/);
});

// ---- stats ----
test('streaks: current counts back from today or yesterday', () => {
  const t = '2026-12-25';
  assert.deepEqual(streaks(['2026-12-25', '2026-12-24', '2026-12-23', '2026-12-20'], t), { current: 3, best: 3, total: 4 });
  assert.equal(streaks(['2026-12-24', '2026-12-23'], t).current, 2, 'not trained yet today keeps the streak alive');
  assert.equal(streaks(['2026-12-22'], t).current, 0);
  assert.equal(streaks([], t).best, 0);
  assert.equal(streaks(['2026-01-01', '2026-01-02', '2026-01-03', '2026-02-01'], t).best, 3);
});
test('calendar grid starts on Monday and marks done days', () => {
  const g = monthGrid(2026, 11, ['2026-12-25', '2026-12-01'], '2026-12-25'); // December 2026 starts on a Tuesday
  assert.equal(g.length % 7, 0);
  assert.equal(g[0].day, '2026-11-30'); assert.equal(g[0].inMonth, false);
  assert.equal(g[1].day, '2026-12-01'); assert.ok(g[1].done);
  assert.ok(g.find((c) => c.day === '2026-12-25').today);
  assert.equal(g.filter((c) => c.inMonth).length, 31);
});
test('week count and weight progress', () => {
  assert.equal(thisWeekCount(['2026-12-21', '2026-12-23', '2026-12-25', '2026-12-20'], '2026-12-25'), 3); // Mon 21st
  assert.deepEqual(weightProgress([{ day: 'a', kg: 78 }], 80, 72), { pct: 25, latest: 78, change: -2 });
  assert.deepEqual(weightProgress([], 80, 72), { pct: 0, latest: 80, change: 0 });
  assert.equal(weightProgress([{ day: 'a', kg: 85 }], 80, 72).pct, 0);
});
test('dates', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01'); assert.equal(diffDays('2026-12-25', '2027-01-01'), 7);
  assert.equal(fmtClock(65), '1:05'); assert.match(dayKey(), /^\d{4}-\d{2}-\d{2}$/);
});
