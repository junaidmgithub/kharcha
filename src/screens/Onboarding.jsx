import React, { useState } from 'react';
import { Btn, Card, Field, Seg, inputCls } from '../components/ui.jsx';
import { targets, validateProfile } from '../core/nutrition.js';

const num = (v) => (v === '' ? NaN : Number(v));

export default function Onboarding({ initial, onSave, onCancel }) {
  const [f, setF] = useState(() => ({
    age: initial ? String(initial.age) : '', sex: initial ? initial.sex : 'male', heightCm: initial ? String(initial.heightCm) : '',
    weightKg: initial ? String(initial.weightKg) : '', targetKg: initial ? String(initial.targetKg) : '',
    equipment: initial ? initial.equipment : 'bodyweight', daysPerWeek: initial ? initial.daysPerWeek : 3,
  }));
  const [shown, setShown] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target ? e.target.value : e });
  const p = { age: num(f.age), sex: f.sex, heightCm: num(f.heightCm), weightKg: num(f.weightKg), targetKg: num(f.targetKg), equipment: f.equipment, daysPerWeek: f.daysPerWeek };
  const errs = validateProfile(p);
  const ok = Object.keys(errs).length === 0;
  const t = ok ? targets(p) : null;
  const E = (k) => (shown ? errs[k] : null);

  return (
    <div className="mx-auto max-w-md space-y-4 p-4 safe-top safe-bottom">
      <div>
        <h1 className="text-2xl font-bold">{initial ? 'Edit your profile' : 'Meet your coach'}</h1>
        <p className="text-slate-400">Everything stays on this phone. Nothing is uploaded.</p>
      </div>
      <Card className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Age" error={E('age')}><input className={inputCls} inputMode="numeric" value={f.age} onChange={set('age')} /></Field>
          <Field label="Height (cm)" error={E('heightCm')}><input className={inputCls} inputMode="decimal" value={f.heightCm} onChange={set('heightCm')} /></Field>
          <Field label="Current weight (kg)" error={E('weightKg')}><input className={inputCls} inputMode="decimal" value={f.weightKg} onChange={set('weightKg')} /></Field>
          <Field label="Target weight (kg)" error={E('targetKg')}><input className={inputCls} inputMode="decimal" value={f.targetKg} onChange={set('targetKg')} /></Field>
        </div>
        <div><div className="mb-1 text-sm text-slate-400">Gender</div>
          <Seg value={f.sex} onChange={set('sex')} options={[['male', 'Male'], ['female', 'Female'], ['other', 'Other']]} /></div>
        <div><div className="mb-1 text-sm text-slate-400">Equipment</div>
          <Seg value={f.equipment} onChange={set('equipment')} options={[['bodyweight', 'Bodyweight'], ['dumbbell', 'Dumbbells'], ['gym', 'Full gym']]} /></div>
        <div><div className="mb-1 text-sm text-slate-400">Workouts per week</div>
          <Seg value={f.daysPerWeek} onChange={(v) => setF({ ...f, daysPerWeek: v })} options={[[2, '2'], [3, '3'], [4, '4'], [5, '5']]} /></div>
      </Card>
      {t ? (
        <Card>
          <div className="text-sm text-slate-400">{t.mode === 'lose' ? 'Weight loss mode: fat-burn circuits, short rests' : 'Weight gain mode: strength training, longer rests'}</div>
          <div className="mt-2 grid grid-cols-2 gap-3 text-center">
            <div><div className="text-3xl font-bold text-accent">{t.kcal}</div><div className="text-xs text-slate-400">kcal per day</div></div>
            <div><div className="text-3xl font-bold text-warm">{t.proteinG} g</div><div className="text-xs text-slate-400">protein per day</div></div>
          </div>
          <div className="mt-2 text-xs text-slate-400">BMR {t.bmr}, maintenance {t.tdee} kcal, BMI {t.bmi}. About {t.weeksToGoal} weeks at a steady pace. These are estimates, not medical advice.</div>
          {t.lowBmiWarning ? <div className="mt-2 text-sm text-warm">Your BMI is already low. Please check with a doctor before losing weight.</div> : null}
        </Card>
      ) : null}
      <div className="flex gap-2">
        {onCancel ? <Btn kind="ghost" onClick={onCancel} className="flex-1">Cancel</Btn> : null}
        <Btn className="flex-1" onClick={() => (ok ? onSave(p) : setShown(true))}>{initial ? 'Save' : 'Start training'}</Btn>
      </div>
    </div>
  );
}
