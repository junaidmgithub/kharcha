import { dayKey, addDays, diffDays, parseDay, weekday } from './dates.js';

// days: array of 'YYYY-MM-DD' with at least one workout (duplicates fine)
export function streaks(days, today = dayKey()) {
  const set = new Set(days);
  // current streak ends today, or yesterday if you haven't trained yet today
  let cur = 0, d = set.has(today) ? today : addDays(today, -1);
  while (set.has(d)) { cur++; d = addDays(d, -1); }
  const sorted = [...set].sort();
  let best = 0, run = 0, prev = null;
  for (const k of sorted) {
    run = prev && diffDays(prev, k) === 1 ? run + 1 : 1;
    if (run > best) best = run;
    prev = k;
  }
  return { current: cur, best, total: set.size };
}

// month grid: weeks start on Monday. cells: {day, inMonth, done, today}
export function monthGrid(year, month, days, today = dayKey()) {
  const set = new Set(days);
  const first = dayKey(new Date(year, month, 1, 12).getTime());
  const lead = (weekday(first) + 6) % 7;
  const start = addDays(first, -lead);
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const k = addDays(start, i);
    const d = new Date(parseDay(k));
    cells.push({ day: k, n: d.getDate(), inMonth: d.getMonth() === month, done: set.has(k), today: k === today });
    if (i >= 34 && d.getMonth() !== month && (i + 1) % 7 === 0) break;
  }
  return cells;
}

export function thisWeekCount(days, today = dayKey()) {
  const mondayOffset = (weekday(today) + 6) % 7;
  const monday = addDays(today, -mondayOffset);
  return new Set(days.filter((k) => k >= monday && k <= today)).size;
}

// weights: [{day, kg}] ascending. Returns points and the progress toward target in percent.
export function weightProgress(weights, startKg, targetKg) {
  if (!weights.length) return { pct: 0, latest: startKg, change: 0 };
  const latest = weights[weights.length - 1].kg;
  const span = targetKg - startKg;
  const pct = span === 0 ? 100 : Math.max(0, Math.min(100, ((latest - startKg) / span) * 100));
  return { pct: Math.round(pct), latest, change: Math.round((latest - startKg) * 10) / 10 };
}
