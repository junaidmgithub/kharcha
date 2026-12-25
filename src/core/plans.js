import { BY_ID } from './exercises.js';

// Session templates [equipment][mode] -> [A, B]. Rotation alternates A and B.
const T = {
  bodyweight: {
    lose: [
      ['jumping_jacks', 'squats', 'push_ups', 'mountain_climbers', 'lunges', 'plank'],
      ['high_knees', 'lunges', 'push_ups', 'glute_bridge', 'mountain_climbers', 'crunches']
    ],
    gain: [
      ['squats', 'push_ups', 'glute_bridge', 'lunges', 'plank', 'crunches'],
      ['push_ups', 'lunges', 'squats', 'crunches', 'glute_bridge', 'plank']
    ]
  },
  dumbbell: {
    lose: [
      ['goblet_squat', 'db_shoulder_press', 'jumping_jacks', 'db_row', 'mountain_climbers', 'db_lunge'],
      ['db_rdl', 'push_ups', 'high_knees', 'db_curl', 'db_floor_press', 'plank']
    ],
    gain: [
      ['db_floor_press', 'db_row', 'db_shoulder_press', 'db_curl', 'plank'],
      ['goblet_squat', 'db_rdl', 'db_lunge', 'glute_bridge', 'crunches']
    ]
  },
  gym: {
    lose: [
      ['barbell_squat', 'push_ups', 'db_row', 'high_knees', 'db_shoulder_press', 'mountain_climbers'],
      ['deadlift', 'jumping_jacks', 'db_floor_press', 'db_lunge', 'db_curl', 'plank']
    ],
    gain: [
      ['bench_press', 'barbell_row', 'overhead_press', 'db_curl', 'plank'],
      ['barbell_squat', 'deadlift', 'db_lunge', 'glute_bridge', 'crunches']
    ]
  }
};

export const CIRCUIT = { work: 40, rest: 30, roundRest: 45, rounds: 3 };
export const MET = { lose: 8, gain: 5 };

export function sessionTitle(mode, ab) {
  if (mode === 'lose') return ab === 0 ? 'Fat-burn circuit A' : 'Fat-burn circuit B';
  return ab === 0 ? 'Strength day A' : 'Strength day B';
}

// sessionIndex: how many workouts completed so far (rotates A / B)
// suggest(exerciseId) -> {weight, reps, reason} | null  (progressive overload, gain mode)
export function buildSession({ mode, equipment, weightKg }, sessionIndex = 0, suggest = () => null) {
  const ab = sessionIndex % 2;
  const ids = T[equipment][mode][ab];
  const steps = [];
  if (mode === 'lose') {
    for (let r = 1; r <= CIRCUIT.rounds; r++) {
      ids.forEach((id, i) => {
        const lastInRound = i === ids.length - 1;
        steps.push({ exerciseId: id, mode: 'time', secs: CIRCUIT.work, round: r, rounds: CIRCUIT.rounds, rest: lastInRound ? CIRCUIT.roundRest : CIRCUIT.rest });
      });
    }
  } else {
    ids.forEach((id, n) => {
      const ex = BY_ID[id];
      const sets = ex.kind === 'time' ? 3 : n === 0 ? 4 : 3;
      const rest = ex.compound ? 90 : 60;
      const sug = ex.kind === 'reps' ? suggest(id) : null;
      for (let s = 1; s <= sets; s++) {
        if (ex.kind === 'time') steps.push({ exerciseId: id, mode: 'time', secs: 45, setNo: s, sets, rest });
        else steps.push({
          exerciseId: id, mode: 'reps', reps: sug ? sug.reps : ex.repMin, weight: ex.loaded ? (sug ? sug.weight : ex.startKg) : 0,
          setNo: s, sets, rest, hint: s === 1 && sug ? sug.reason : ''
        });
      }
    });
  }
  steps.forEach((s, i) => { s.i = i; });
  if (steps.length) steps[steps.length - 1].rest = 0;
  const secs = estimateSeconds(steps);
  return {
    mode, ab, title: sessionTitle(mode, ab), steps,
    estMinutes: Math.round(secs / 60),
    estKcal: Math.round(MET[mode] * weightKg * (secs / 3600))
  };
}

// reps take ~3s each (tempo); time steps use their own length; plus the 10s get-ready
export function estimateSeconds(steps) {
  return 10 + steps.reduce((t, s) => t + (s.mode === 'time' ? s.secs : s.reps * 3 + 5) + s.rest, 0);
}

export function kcalFor(mode, weightKg, activeSecs) {
  return Math.round(MET[mode] * weightKg * (activeSecs / 3600));
}
