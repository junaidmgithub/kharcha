// Progressive overload: double progression. Reach the top of the rep range on every set, then add weight.
// logs: [{session_id, set_no, weight, reps}] for ONE exercise, newest session first or any order.
export function suggestNext(ex, logs) {
  const none = { weight: ex.loaded ? ex.startKg : 0, reps: ex.repMin, reason: '', fresh: true };
  if (!logs || !logs.length) return none;

  const lastSession = Math.max(...logs.map((l) => l.session_id));
  const sets = logs.filter((l) => l.session_id === lastSession);
  const weight = Math.max(...sets.map((l) => l.weight || 0));
  const atWeight = sets.filter((l) => (l.weight || 0) === weight);
  const minReps = Math.min(...atWeight.map((l) => l.reps));
  const bestReps = Math.max(...atWeight.map((l) => l.reps));
  const cleared = atWeight.length >= 2 && minReps >= ex.repMax;

  if (!ex.loaded) {
    if (minReps >= ex.repMax) return { weight: 0, reps: ex.repMax, reason: `You hit ${ex.repMax} reps on every set. Try a harder variation, slower reps or a pause at the bottom.`, fresh: false };
    return { weight: 0, reps: Math.min(ex.repMax, bestReps + 1), reason: `Last time you reached ${bestReps} reps. Aim for ${Math.min(ex.repMax, bestReps + 1)}.`, fresh: false };
  }
  if (cleared) {
    const next = Math.round((weight + ex.step) * 100) / 100;
    return { weight: next, reps: ex.repMin, reason: `You hit ${ex.repMax} reps on every set at ${weight} kg. Add ${ex.step} kg.`, fresh: false };
  }
  if (minReps < Math.max(1, ex.repMin - 2)) {
    // missed the bottom of the range by a lot: hold the weight, build back up
    return { weight, reps: ex.repMin, reason: `Last time was tough at ${weight} kg. Stay here and own ${ex.repMin} reps.`, fresh: false };
  }
  return { weight, reps: Math.min(ex.repMax, bestReps + 1), reason: `Stay at ${weight} kg and aim for ${Math.min(ex.repMax, bestReps + 1)} reps.`, fresh: false };
}
