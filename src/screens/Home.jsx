import React, { useEffect, useState } from 'react';
import { Btn, Card, Spinner } from '../components/ui.jsx';
import Anim from '../components/Anim.jsx';
import { BY_ID } from '../core/exercises.js';
import { buildSession } from '../core/plans.js';
import { targets } from '../core/nutrition.js';
import { streaks, thisWeekCount } from '../core/stats.js';
import { loadSuggest } from '../services/plan.js';

export default function Home({ store, profile, current, dataTick, onStart }) {
  const [s, setS] = useState(null);
  useEffect(() => {
    let dead = false;
    (async () => {
      const t = targets({ ...profile, weightKg: current });
      const [count, days, suggest] = await Promise.all([store.countSessions(), store.sessionDays(), loadSuggest(store)]);
      const session = buildSession({ mode: t.mode, equipment: profile.equipment, weightKg: current }, count, suggest);
      const list = days.map((d) => d.day);
      if (!dead) setS({ t, session, st: streaks(list), week: thisWeekCount(list) });
    })();
    return () => { dead = true; };
  }, [store, profile, current, dataTick]);
  if (!s) return <Spinner />;
  const { t, session, st, week } = s;
  const names = [...new Set(session.steps.map((x) => x.exerciseId))].map((id) => BY_ID[id]);
  const first = BY_ID[session.steps[0].exerciseId];
  const lose = t.mode === 'lose';
  return (
    <div className="space-y-4 p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Today</h1>
        <div className="rounded-full bg-panel border border-line px-3 py-1 text-sm">🔥 {st.current} day streak</div>
      </div>
      <Card>
        <div className="text-sm text-slate-400">{lose ? 'Weight loss mode' : 'Weight gain mode'} · {session.estMinutes} min · ~{session.estKcal} kcal</div>
        <div className="mt-1 text-xl font-semibold">{session.title}</div>
        <Anim anim={first.anim} prop={first.prop} label={first.name} size={150} />
        <ul className="mt-2 space-y-1 text-slate-300">
          {names.map((e) => <li key={e.id}>• {e.name}</li>)}
        </ul>
        <div className="mt-2 text-sm text-slate-400">{lose ? 'Circuit: 3 rounds, 40 s work, 30 s rest.' : 'Strength: 3 to 4 sets, 60 to 90 s rest. Your coach suggests weights from your last session.'}</div>
        <Btn className="mt-4 w-full py-4 text-lg" onClick={() => onStart({ ...session, weightKg: current })}>Start workout</Btn>
      </Card>
      <div className="grid grid-cols-3 gap-3 text-center">
        <Card><div className="text-2xl font-bold text-accent">{t.kcal}</div><div className="text-xs text-slate-400">kcal target</div></Card>
        <Card><div className="text-2xl font-bold text-warm">{t.proteinG} g</div><div className="text-xs text-slate-400">protein target</div></Card>
        <Card><div className="text-2xl font-bold">{week}/{profile.daysPerWeek}</div><div className="text-xs text-slate-400">this week</div></Card>
      </div>
    </div>
  );
}
