// Turns machine events into what the coach says and which haptic to fire.
// Tones: encouraging | direct | minimal. Variants rotate with the step index (deterministic, testable).
import { getExercise } from './exercises.js';

export const TONES = ['encouraging', 'direct', 'minimal'];

const pick = (list, n) => list[Math.abs(n) % list.length];

const LINES = {
  welcome:  { encouraging: ['Let\'s do this. Get ready.', 'Great to see you. Get ready.'], direct: ['Get ready.'], minimal: [] },
  go:       { encouraging: ['Go! You\'ve got this.', 'Go, strong and steady.', 'Go! Make it count.'], direct: ['Go.', 'Start.'], minimal: [] },
  half:     { encouraging: ['Halfway there. Keep pushing!', 'Half done. Stay strong.'], direct: ['Halfway.'], minimal: [] },
  nextUp:   { encouraging: ['Next up: {name}. {cue}', 'Coming up: {name}. {cue}'], direct: ['Next: {name}. {cue}'], minimal: ['{name}.'] },
  rest:     { encouraging: ['Nice work. Breathe.'], direct: ['Rest.'], minimal: [] },
  reps:     { encouraging: ['{reps} reps. Smooth and controlled.', '{reps} reps. Focus on form.'], direct: ['{reps} reps.'], minimal: ['{reps}.'] },
  reps_wt:  { encouraging: ['{reps} reps at {weight} kilos. Smooth and controlled.'], direct: ['{reps} reps, {weight} kilos.'], minimal: ['{reps} at {weight}.'] },
  setLine:  { encouraging: ['Set {setNo} of {sets}.'], direct: ['Set {setNo} of {sets}.'], minimal: [] },
  complete: { encouraging: ['Workout complete. Fantastic effort today!', 'That\'s a wrap. Great job today!'], direct: ['Workout complete.'], minimal: ['Done.'] }
};

const fill = (t, vars) => t.replace(/\{(\w+)\}/g, (_, k) => (vars[k] == null ? '' : vars[k]));
const say = (key, tone, n, vars = {}) => {
  const list = LINES[key][tone] || LINES[key].direct;
  return list.length ? fill(pick(list, n), vars).replace(/\s+/g, ' ').trim() : '';
};

// plan: {steps}; ev: machine event; settings: {tone, voice, haptics}
// returns [{speak?: string, haptic?: 'tick'|'go'|'done'|'soft'}]
export function react(ev, state, steps, settings) {
  const out = [];
  const tone = settings.tone || 'encouraging';
  const add = (speak, haptic) => out.push({ speak: settings.voice === false ? '' : speak || '', haptic: settings.haptics === false ? '' : haptic || '' });

  if (ev.e === 'count') { add(String(ev.n), 'tick'); return out; }
  if (ev.e === 'half') { add(say('half', tone, state.idx), 'soft'); return out; }
  if (ev.e === 'complete') { add(say('complete', tone, steps.length), 'done'); return out; }

  if (ev.e === 'enter') {
    const st = steps[ev.idx];
    const ex = st && getExercise(st.exerciseId);
    if (ev.phase === 'GET_READY') {
      add(say('welcome', tone, 0) + (tone === 'minimal' ? '' : ' ' + say('nextUp', tone, 0, { name: ex.name, cue: ex.cue })), 'soft');
    } else if (ev.phase === 'WORK') {
      let text = say('go', tone, ev.idx);
      if (st.mode === 'reps') {
        text = st.weight ? say('reps_wt', tone, ev.idx, { reps: st.reps, weight: st.weight }) : say('reps', tone, ev.idx, { reps: st.reps });
        if (st.sets > 1 && tone !== 'minimal') text = say('setLine', tone, ev.idx, st) + ' ' + text;
      }
      add(text, 'go');
    } else if (ev.phase === 'REST') {
      const nx = steps[ev.idx + 1];
      const nex = nx && getExercise(nx.exerciseId);
      // same exercise again (another set): a short rest line; otherwise name the next exercise with its form cue
      if (nex && nx.exerciseId === st.exerciseId) add(say('rest', tone, ev.idx) + (tone === 'minimal' ? '' : ' Same again.'), 'soft');
      else if (nex) add(say('nextUp', tone, ev.idx, { name: nex.name, cue: nex.cue }), 'soft');
    }
  }
  return out;
}
