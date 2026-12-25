// Exercise library. `anim` points at a bundled Lottie file. `cue` is spoken during rest.
// loaded = tracked with weight. step = smallest sensible weight jump (kg).
const E = (id, name, anim, equip, o = {}) => ({
  id, name, anim, equip, kind: 'reps', compound: false, loaded: false, repMin: 8, repMax: 12, step: 2, startKg: 0, ...o
});

export const EXERCISES = [
  E('jumping_jacks', 'Jumping Jacks', 'jumping_jack', 'bodyweight', { kind: 'time', cue: 'Land softly and keep your core tight.' }),
  E('high_knees', 'High Knees', 'high_knees', 'bodyweight', { kind: 'time', cue: 'Drive your knees to hip height and stay tall.' }),
  E('mountain_climbers', 'Mountain Climbers', 'mountain_climber', 'bodyweight', { kind: 'time', cue: 'Hips low, shoulders over wrists, drive your knees in.' }),
  E('squats', 'Squats', 'squat', 'bodyweight', { compound: true, repMin: 10, repMax: 20, cue: 'Keep your chest up and push your knees out.' }),
  E('push_ups', 'Push-ups', 'push_up', 'bodyweight', { compound: true, repMin: 8, repMax: 20, cue: 'Keep your body in one straight line.' }),
  E('lunges', 'Lunges', 'lunge', 'bodyweight', { compound: true, repMin: 10, repMax: 20, cue: 'Take a long step and keep your front knee over your ankle.' }),
  E('plank', 'Plank', 'plank', 'bodyweight', { kind: 'time', cue: 'Squeeze your glutes and keep your hips level.' }),
  E('glute_bridge', 'Glute Bridge', 'glute_bridge', 'bodyweight', { repMin: 10, repMax: 20, cue: 'Drive through your heels and squeeze at the top.' }),
  E('crunches', 'Crunches', 'crunch', 'bodyweight', { repMin: 10, repMax: 20, cue: 'Chin off your chest. Curl your ribs toward your hips.' }),

  E('goblet_squat', 'Goblet Squat', 'squat', 'dumbbell', { compound: true, loaded: true, startKg: 8, prop: 'dumbbell', cue: 'Hold the weight at your chest and sit between your hips.' }),
  E('db_shoulder_press', 'Dumbbell Shoulder Press', 'shoulder_press', 'dumbbell', { compound: true, loaded: true, startKg: 6, prop: 'dumbbell', cue: 'Ribs down. Press straight up, no arching.' }),
  E('db_curl', 'Dumbbell Curl', 'curl', 'dumbbell', { loaded: true, startKg: 5, step: 1, prop: 'dumbbell', cue: 'Elbows pinned to your sides. Lower slowly.' }),
  E('db_row', 'Dumbbell Row', 'row', 'dumbbell', { compound: true, loaded: true, startKg: 8, prop: 'dumbbell', cue: 'Flat back. Pull your elbow toward your hip.' }),
  E('db_rdl', 'Romanian Deadlift', 'hinge', 'dumbbell', { compound: true, loaded: true, startKg: 10, prop: 'dumbbell', cue: 'Push your hips back and keep the weights close to your legs.' }),
  E('db_floor_press', 'Dumbbell Floor Press', 'bench_press', 'dumbbell', { compound: true, loaded: true, startKg: 8, prop: 'dumbbell', cue: 'Elbows at forty-five degrees. Press up and together.' }),
  E('db_lunge', 'Dumbbell Lunge', 'lunge', 'dumbbell', { compound: true, loaded: true, startKg: 6, prop: 'dumbbell', cue: 'Stay upright and step long.' }),

  E('barbell_squat', 'Barbell Squat', 'squat', 'gym', { compound: true, loaded: true, startKg: 20, step: 2.5, repMin: 6, repMax: 10, prop: 'barbell', cue: 'Brace your core, chest up, knees tracking over your toes.' }),
  E('bench_press', 'Bench Press', 'bench_press', 'gym', { compound: true, loaded: true, startKg: 20, step: 2.5, prop: 'barbell', cue: 'Shoulder blades back. Lower to mid chest and press.' }),
  E('deadlift', 'Deadlift', 'hinge', 'gym', { compound: true, loaded: true, startKg: 30, step: 2.5, repMin: 5, repMax: 8, prop: 'barbell', cue: 'Bar close to your shins. Push the floor away and keep your back flat.' }),
  E('overhead_press', 'Overhead Press', 'shoulder_press', 'gym', { compound: true, loaded: true, startKg: 15, step: 2.5, prop: 'barbell', cue: 'Squeeze your glutes. Press the bar in a straight line.' }),
  E('barbell_row', 'Barbell Row', 'row', 'gym', { compound: true, loaded: true, startKg: 20, step: 2.5, prop: 'barbell', cue: 'Hinge forward, flat back, pull the bar to your belly.' })
];

export const BY_ID = Object.fromEntries(EXERCISES.map((e) => [e.id, e]));
export const ANIM_KEYS = [...new Set(EXERCISES.map((e) => e.anim))];
export const getExercise = (id) => BY_ID[id];
