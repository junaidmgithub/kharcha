import React, { useState } from 'react';
import { Btn, Card, Modal, Seg, Toggle, inputCls } from '../components/ui.jsx';
import { saveSettings } from '../services/store.js';
import { applyReminders } from '../services/notify.js';
import { speak, diagnose } from '../services/speech.js';
import { buzz } from '../services/haptics.js';
import { pushBack } from '../back.js';

// Capacitor weekdays: 1 = Sunday ... 7 = Saturday
const DAYS = [[2, 'M'], [3, 'T'], [4, 'W'], [5, 'T'], [6, 'F'], [7, 'S'], [1, 'S']];
const TEST = { encouraging: 'Next up: squats. Keep your chest up. You have got this.', direct: 'Next up: squats. Chest up.', minimal: 'Squats.' };

export default function Settings({ store, settings, onSettings, onEditProfile, onWiped }) {
  const [msg, setMsg] = useState('');
  const [vmsg, setVmsg] = useState('');
  const [wipe, setWipe] = useState(false);
  const update = async (patch) => { const n = { ...settings, ...patch }; onSettings(n); await saveSettings(store, n); return n; };
  const rem = settings.reminders;
  const setRem = async (patch) => {
    const n = await update({ reminders: { ...rem, ...patch } });
    const r = await applyReminders(n.reminders);
    setMsg(!n.reminders.enabled ? 'Reminders off.' : r.ok ? `Reminders set for ${r.count} day(s).` : r.reason === 'web' ? 'Reminders only work in the installed app.' : r.reason === 'denied' ? 'Notification permission was denied. Allow it in system settings.' : 'Could not schedule reminders.');
  };
  React.useEffect(() => (wipe ? pushBack(() => setWipe(false)) : undefined), [wipe]);

  return (
    <div className="space-y-4 p-4">
      <h1 className="text-2xl font-bold">Settings</h1>
      <Card className="space-y-3">
        <div className="text-lg font-semibold">Coach</div>
        <Toggle label="Voice coaching" on={settings.voice} onChange={(v) => update({ voice: v })} />
        <div><div className="mb-1 text-sm text-slate-400">Tone</div>
          <Seg value={settings.tone} onChange={(v) => update({ tone: v })} options={[['encouraging', 'Encouraging'], ['direct', 'Direct'], ['minimal', 'Minimal']]} /></div>
        <div><div className="text-sm text-slate-400">Speech rate {settings.rate.toFixed(1)}x</div>
          <input type="range" min="0.6" max="1.6" step="0.1" value={settings.rate} onChange={(e) => update({ rate: Number(e.target.value) })} className="w-full accent-emerald-400" /></div>
        <div><div className="text-sm text-slate-400">Pitch {settings.pitch.toFixed(1)}</div>
          <input type="range" min="0.6" max="1.6" step="0.1" value={settings.pitch} onChange={(e) => update({ pitch: Number(e.target.value) })} className="w-full accent-emerald-400" /></div>
        <Toggle label="Haptic taps" on={settings.haptics} onChange={(v) => update({ haptics: v })} />
        <Btn kind="ghost" className="w-full" onClick={async () => { if (settings.haptics) buzz('go'); if (!settings.voice) return setVmsg('Voice coaching is switched off above.'); const r = await speak(TEST[settings.tone], { rate: settings.rate, pitch: settings.pitch }); setVmsg(r && r.ok ? 'Sent to the speech engine. If you heard nothing: raise media volume, and check the engine below.' : 'Speech failed: ' + (r && r.error) + '. ' + await diagnose()); }}>Test voice and haptics</Btn>
        {vmsg ? <div className="text-sm text-warm">{vmsg}</div> : null}
        <Btn kind="ghost" className="w-full" onClick={async () => setVmsg(await diagnose())}>Check speech engine</Btn>
        <div className="text-xs text-slate-400">Voice is spoken with your phone's own text-to-speech, offline. Whether background music is lowered depends on your phone and its speech engine.</div>
      </Card>
      <Card className="space-y-3">
        <div className="text-lg font-semibold">Reminders</div>
        <Toggle label="Workout reminders" on={rem.enabled} onChange={(v) => setRem({ enabled: v })} />
        <div className="flex gap-1">{DAYS.map(([v, l], i) => (
          <button key={i} onClick={() => setRem({ days: rem.days.includes(v) ? rem.days.filter((x) => x !== v) : [...rem.days, v].sort((a, b) => a - b) })}
            className={`h-11 flex-1 rounded-xl text-sm ${rem.days.includes(v) ? 'bg-accent text-ink font-bold' : 'bg-ink border border-line text-slate-300'}`}>{l}</button>))}</div>
        <input type="time" className={inputCls} value={rem.time} onChange={(e) => e.target.value && setRem({ time: e.target.value })} />
        {msg ? <div className="text-sm text-slate-300">{msg}</div> : null}
      </Card>
      <Card className="space-y-2">
        <div className="text-lg font-semibold">Profile and data</div>
        <Btn kind="ghost" className="w-full" onClick={onEditProfile}>Edit profile and goal</Btn>
        <Btn kind="danger" className="w-full" onClick={() => setWipe(true)}>Delete all my data</Btn>
        <div className="text-xs text-slate-400">FitCoach works fully offline. Your workouts, weights and photos never leave this phone.</div>
      </Card>
      {wipe ? (
        <Modal title="Delete everything?" actions={<>
          <Btn kind="ghost" className="flex-1" onClick={() => setWipe(false)}>Cancel</Btn>
          <Btn kind="danger" className="flex-1" onClick={async () => { await applyReminders({ enabled: false, days: [], time: '07:00' }); await store.wipe(); setWipe(false); onWiped(); }}>Delete</Btn>
        </>}>Profile, workout history, weights and photo records will be removed. This cannot be undone.</Modal>
      ) : null}
    </div>
  );
}
