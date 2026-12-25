import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Btn, Modal } from '../components/ui.jsx';
import Anim from '../components/Anim.jsx';
import { BY_ID } from '../core/exercises.js';
import { create, reduce, eventsBetween, nextStep } from '../core/machine.js';
import { react as coachReact } from '../core/coach.js';
import { kcalFor } from '../core/plans.js';
import { dayKey, fmtClock } from '../core/dates.js';
import { speak, stopSpeaking } from '../services/speech.js';
import { buzz } from '../services/haptics.js';
import { keepAwake, allowSleep } from '../services/awake.js';
import { pushBack } from '../back.js';

export default function Player({ session, settings, store, onClose }) {
  const steps = session.steps;
  const started = useRef(Date.now());
  const ref = useRef(create(steps));
  const [st, setSt] = useState(ref.current);
  const [confirm, setConfirm] = useState(false);
  const [saved, setSaved] = useState(null);
  const [adj, setAdj] = useState({ weight: null, reps: null });
  const saving = useRef(false);

  const run = useCallback((action) => {
    const prev = ref.current;
    const next = reduce(prev, action, steps);
    if (next === prev) return;
    ref.current = next;
    setSt(next);
    for (const ev of eventsBetween(prev, next, steps)) {
      for (const out of coachReact(ev, next, steps, settings)) {
        if (out.speak && settings.voice) speak(out.speak, { rate: settings.rate, pitch: settings.pitch });
        if (out.haptic && settings.haptics) buzz(out.haptic);
      }
    }
  }, [steps, settings]);

  useEffect(() => { keepAwake(); return () => { allowSleep(); stopSpeaking(); }; }, []);
  useEffect(() => {
    const id = setInterval(() => run({ type: 'TICK' }), 1000);
    return () => clearInterval(id);
  }, [run]);

  // reset the weight/reps steppers whenever a new work step starts
  const stepKey = st.phase === 'WORK' ? st.idx : -1;
  useEffect(() => {
    if (stepKey >= 0) setAdj({ weight: steps[stepKey].weight || 0, reps: steps[stepKey].reps || 0 });
  }, [stepKey, steps]);

  // Android back: pause and ask before leaving.
  useEffect(() => pushBack(() => {
    if (ref.current.phase === 'DONE') return onClose(false);
    if (confirm) { setConfirm(false); run({ type: 'RESUME' }); } else { run({ type: 'PAUSE' }); setConfirm(true); }
  }), [confirm, run, onClose]);

  // save once when finished
  useEffect(() => {
    if (st.phase !== 'DONE' || saving.current) return;
    saving.current = true;
    (async () => {
      const done = st.completed;
      const info = { secs: st.elapsed, kcal: kcalFor(session.mode, session.weightKg, st.elapsed), sets: done.length };
      if (done.length) {
        await store.addSession({
          day: dayKey(), started: started.current, secs: st.elapsed, mode: session.mode, title: session.title, kcal: info.kcal,
          stepsDone: done.length, stepsTotal: steps.length,
        }, done.map((c) => ({ exerciseId: c.exerciseId, setNo: c.setNo, weight: c.weight || null, reps: c.reps || null, secs: c.secs ?? null })));
      }
      setSaved({ ...info, counted: done.length > 0 });
    })();
  }, [st.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  if (st.phase === 'DONE') {
    return (
      <div className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-ink p-6 text-center safe-top safe-bottom">
        <div className="text-6xl">🎉</div>
        <h1 className="mt-3 text-3xl font-bold">{saved && saved.counted ? 'Workout done' : 'Workout ended'}</h1>
        {saved ? (
          <div className="mt-4 grid w-full max-w-xs grid-cols-3 gap-3">
            <div><div className="text-2xl font-bold text-accent">{fmtClock(saved.secs)}</div><div className="text-xs text-slate-400">time</div></div>
            <div><div className="text-2xl font-bold text-warm">{saved.kcal}</div><div className="text-xs text-slate-400">kcal (est.)</div></div>
            <div><div className="text-2xl font-bold">{saved.sets}</div><div className="text-xs text-slate-400">sets</div></div>
          </div>
        ) : null}
        {saved && !saved.counted ? <p className="mt-3 text-slate-400">No sets were completed, so nothing was saved.</p> : null}
        <Btn className="mt-8 w-full max-w-xs py-4 text-lg" onClick={() => onClose(true)}>Back home</Btn>
      </div>
    );
  }

  const cur = steps[Math.min(st.idx, steps.length - 1)];
  const next = nextStep(st, steps);
  const showStep = st.phase === 'REST' ? steps[st.idx + 1] : st.phase === 'GET_READY' ? steps[0] : cur;
  const ex = BY_ID[showStep.exerciseId];
  const isRepWork = st.phase === 'WORK' && cur.mode === 'reps';
  const phaseLabel = { GET_READY: 'Get ready', WORK: 'Work', REST: 'Rest' }[st.phase];
  const pct = st.total ? Math.max(0, Math.min(100, ((st.total - (st.remaining ?? 0)) / st.total) * 100)) : 0;
  const color = st.phase === 'WORK' ? 'text-accent' : st.phase === 'REST' ? 'text-sky-300' : 'text-warm';
  const bar = st.phase === 'WORK' ? 'bg-accent' : st.phase === 'REST' ? 'bg-sky-300' : 'bg-warm';
  const setInfo = showStep.setNo ? `Set ${showStep.setNo} of ${showStep.sets}` : showStep.round ? `Round ${showStep.round} of ${showStep.rounds}` : '';
  const progress = `${Math.min(st.idx + (st.phase === 'REST' ? 1 : 0), steps.length)} / ${steps.length} done`;

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-ink safe-top safe-bottom">
      <div className="flex items-center justify-between px-4 pt-2 text-sm text-slate-400">
        <button onClick={() => { run({ type: 'PAUSE' }); setConfirm(true); }} className="rounded-xl border border-line px-3 py-2">End</button>
        <div>{progress}</div>
        <div>{fmtClock(st.elapsed)}</div>
      </div>
      <div className="mt-2 h-2 bg-line"><div className={`h-2 ${bar}`} style={{ width: `${pct}%`, transition: 'width 1s linear' }} /></div>

      <div className="flex flex-1 flex-col items-center justify-center px-4 text-center">
        <div className={`text-sm font-semibold uppercase tracking-widest ${color}`}>{st.paused ? 'Paused' : phaseLabel}</div>
        {st.remaining != null ? <div className={`text-8xl font-bold tabular-nums ${color}`} data-testid="clock">{st.remaining}</div> : <div className={`text-5xl font-bold ${color}`}>{cur.reps} reps</div>}
        <div className="mt-1 text-2xl font-semibold">{st.phase === 'REST' ? `Next: ${ex.name}` : ex.name}</div>
        <div className="text-slate-400">{setInfo}{showStep.weight ? ` · ${showStep.weight} kg` : ''}</div>
        <Anim anim={ex.anim} prop={ex.prop} label={ex.name} size={200} />
        {st.phase === 'REST' ? <div className="max-w-xs text-slate-300">{ex.cue}</div> : null}
        {st.phase === 'WORK' && cur.hint ? <div className="max-w-xs text-sm text-warm">{cur.hint}</div> : null}
        {isRepWork ? (
          <div className="mt-2 flex items-center gap-4">
            {ex.loaded ? (
              <div className="flex items-center gap-2">
                <button className="h-12 w-12 rounded-xl bg-panel border border-line text-2xl" onClick={() => setAdj((a) => ({ ...a, weight: Math.max(0, Math.round((a.weight - ex.step) * 100) / 100) }))}>−</button>
                <div className="w-20 text-lg">{adj.weight} kg</div>
                <button className="h-12 w-12 rounded-xl bg-panel border border-line text-2xl" onClick={() => setAdj((a) => ({ ...a, weight: Math.round((a.weight + ex.step) * 100) / 100 }))}>+</button>
              </div>
            ) : null}
            <div className="flex items-center gap-2">
              <button className="h-12 w-12 rounded-xl bg-panel border border-line text-2xl" onClick={() => setAdj((a) => ({ ...a, reps: Math.max(0, a.reps - 1) }))}>−</button>
              <div className="w-16 text-lg">{adj.reps} reps</div>
              <button className="h-12 w-12 rounded-xl bg-panel border border-line text-2xl" onClick={() => setAdj((a) => ({ ...a, reps: a.reps + 1 }))}>+</button>
            </div>
          </div>
        ) : null}
      </div>

      <div className="space-y-3 px-4 pb-3">
        {isRepWork ? <Btn className="w-full py-5 text-xl" onClick={() => run({ type: 'DONE_REP', weight: adj.weight, reps: adj.reps })}>Done</Btn> : null}
        <div className="grid grid-cols-4 gap-2">
          <Btn kind="ghost" className="py-5" onClick={() => run({ type: 'PREV' })} aria-label="Previous">⏮<div className="text-xs">Prev</div></Btn>
          <Btn kind="ghost" className="py-5" onClick={() => run({ type: st.paused ? 'RESUME' : 'PAUSE' })}>{st.paused ? '▶' : '⏸'}<div className="text-xs">{st.paused ? 'Resume' : 'Pause'}</div></Btn>
          <Btn kind="ghost" className="py-5" onClick={() => run({ type: 'SKIP' })}>⏭<div className="text-xs">Skip</div></Btn>
          <Btn kind="ghost" className="py-5" disabled={st.phase !== 'REST'} onClick={() => run({ type: 'ADD_REST' })}>+15<div className="text-xs">Rest</div></Btn>
        </div>
      </div>

      {confirm ? (
        <Modal title="End this workout?" actions={<>
          <Btn kind="ghost" className="flex-1" onClick={() => { setConfirm(false); run({ type: 'RESUME' }); }}>Keep going</Btn>
          <Btn kind="danger" className="flex-1" onClick={() => { setConfirm(false); run({ type: 'END' }); }}>End</Btn>
        </>}>Sets you already finished will be saved.</Modal>
      ) : null}
    </div>
  );
}
