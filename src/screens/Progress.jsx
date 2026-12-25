import React, { useEffect, useRef, useState } from 'react';
import { Btn, Card, Modal, Spinner, inputCls } from '../components/ui.jsx';
import WeightChart from '../components/WeightChart.jsx';
import Calendar from '../components/Calendar.jsx';
import { streaks, weightProgress } from '../core/stats.js';
import { dayKey, shortDate } from '../core/dates.js';
import { compress, savePhoto, loadPhoto, removePhoto } from '../services/photos.js';
import { pushBack } from '../back.js';

function Photo({ p, onOpen }) {
  const [src, setSrc] = useState(null);
  useEffect(() => { let dead = false; loadPhoto(p.path).then((s) => { if (!dead) setSrc(s); }).catch(() => {}); return () => { dead = true; }; }, [p.path]);
  return (
    <button onClick={() => src && onOpen(p, src)} className="aspect-square overflow-hidden rounded-xl bg-ink border border-line">
      {src ? <img src={src} alt={`Progress ${p.day}`} className="h-full w-full object-cover" /> : null}
    </button>
  );
}

export default function Progress({ store, profile, onChanged, dataTick }) {
  const [d, setD] = useState(null);
  const [val, setVal] = useState('');
  const [err, setErr] = useState('');
  const [view, setView] = useState(null);
  const file = useRef(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let dead = false;
    (async () => {
      const [weights, days, photos] = await Promise.all([store.weights(), store.sessionDays(), store.photos()]);
      if (!dead) setD({ weights, days, photos });
    })();
    return () => { dead = true; };
  }, [store, tick, dataTick]);
  useEffect(() => (view ? pushBack(() => setView(null)) : undefined), [view]);

  if (!d) return <Spinner />;
  const list = d.days.map((x) => x.day);
  const st = streaks(list);
  const wp = weightProgress(d.weights, profile.weightKg, profile.targetKg);
  const reload = () => { setTick((n) => n + 1); onChanged && onChanged(); };

  const addWeight = async () => {
    const kg = Number(val);
    if (!(kg >= 30 && kg <= 250)) return setErr('Enter a weight between 30 and 250 kg.');
    setErr(''); await store.logWeight(dayKey(), Math.round(kg * 10) / 10); setVal(''); reload();
  };
  const addPhoto = async (e) => {
    const f = e.target.files && e.target.files[0]; e.target.value = '';
    if (!f) return;
    try { const data = await compress(f); const path = await savePhoto(data, dayKey()); await store.addPhoto(dayKey(), path); reload(); }
    catch (x) { setErr('Could not save that photo.'); }
  };

  return (
    <div className="space-y-4 p-4">
      <h1 className="text-2xl font-bold">Progress</h1>
      <Card>
        <div className="flex items-baseline justify-between">
          <div className="text-lg font-semibold">Weight</div>
          <div className="text-sm text-slate-400">{d.weights.length ? `${wp.latest} kg now · ${wp.change > 0 ? '+' : ''}${wp.change} kg · ${wp.pct}% to goal` : `Start ${profile.weightKg} kg`}</div>
        </div>
        <WeightChart weights={d.weights} targetKg={profile.targetKg} />
        <div className="mt-2 flex gap-2">
          <input className={`${inputCls} mt-0 flex-1`} inputMode="decimal" placeholder="Today's weight (kg)" value={val} onChange={(e) => setVal(e.target.value)} />
          <Btn onClick={addWeight}>Log</Btn>
        </div>
        {err ? <div className="mt-1 text-xs text-red-300">{err}</div> : null}
      </Card>
      <Card>
        <div className="mb-2 flex items-baseline justify-between"><div className="text-lg font-semibold">Streak</div>
          <div className="text-sm text-slate-400">{st.current} now · best {st.best} · {st.total} workout days</div></div>
        <Calendar days={list} />
      </Card>
      <Card>
        <div className="mb-2 flex items-center justify-between"><div className="text-lg font-semibold">Photos</div>
          <Btn kind="ghost" className="px-3 py-2 text-sm" onClick={() => file.current && file.current.click()}>Add photo</Btn></div>
        <input ref={file} type="file" accept="image/*" className="hidden" onChange={addPhoto} />
        {d.photos.length ? <div className="grid grid-cols-3 gap-2">{d.photos.map((p) => <Photo key={p.id} p={p} onOpen={(ph, src) => setView({ ph, src })} />)}</div>
          : <div className="text-sm text-slate-400">Photos stay on this phone only.</div>}
      </Card>
      {view ? (
        <Modal title={shortDate(view.ph.day)} actions={<>
          <Btn kind="ghost" className="flex-1" onClick={() => setView(null)}>Close</Btn>
          <Btn kind="danger" className="flex-1" onClick={async () => { await removePhoto(view.ph.path); await store.deletePhoto(view.ph.id); setView(null); reload(); }}>Delete</Btn>
        </>}><img src={view.src} alt="Progress" className="max-h-80 w-full rounded-xl object-contain" /></Modal>
      ) : null}
    </div>
  );
}
