import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Spinner } from './components/ui.jsx';
import Home from './screens/Home.jsx';
import Onboarding from './screens/Onboarding.jsx';
import { getStore } from './services/db.js';
import { DEFAULT_SETTINGS, PROFILE_KEY, getSettings } from './services/store.js';
import { dayKey } from './core/dates.js';
import { handleBack } from './back.js';
import { isNative } from './services/platform.js';

const Player = lazy(() => import('./screens/Player.jsx'));
const Progress = lazy(() => import('./screens/Progress.jsx'));
const Settings = lazy(() => import('./screens/Settings.jsx'));

const TABS = [['home', 'Today', '🏠'], ['progress', 'Progress', '📈'], ['settings', 'Settings', '⚙️']];

export default function App() {
  const [store, setStore] = useState(null);
  const [profile, setProfile] = useState(undefined); // undefined = loading, null = none
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [current, setCurrent] = useState(0);
  const [tab, setTab] = useState('home');
  const [session, setSession] = useState(null);
  const [editing, setEditing] = useState(false);
  const [tick, setTick] = useState(0);
  const [toast, setToast] = useState('');
  const lastBack = useRef(0);
  const nav = useRef({ tab: 'home', editing: false });
  nav.current = { tab, editing, profile };

  const refresh = useCallback(async (s) => {
    const st = s || store; if (!st) return;
    const p = await st.getKv(PROFILE_KEY, null);
    const w = await st.weights();
    setProfile(p); setCurrent(w.length ? w[w.length - 1].kg : p ? p.weightKg : 0);
    setTick((n) => n + 1);
  }, [store]);

  useEffect(() => {
    (async () => {
      const s = await getStore();
      setStore(s); setSettings(await getSettings(s)); await refresh(s);
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Android back button: close the top layer, then go home, then double-press to exit.
  useEffect(() => {
    if (!isNative()) return undefined;
    let handle = null, dead = false;
    (async () => {
      const { App: CapApp } = await import('@capacitor/app');
      handle = await CapApp.addListener('backButton', () => {
        if (handleBack()) return;
        const n = nav.current;
        if (n.editing && n.profile) { setEditing(false); return; }
        if (n.tab !== 'home') { setTab('home'); return; }
        const now = Date.now();
        if (now - lastBack.current < 2000) { CapApp.exitApp(); return; }
        lastBack.current = now; setToast('Press back again to exit'); setTimeout(() => setToast(''), 2000);
      });
      if (dead) handle.remove();
    })();
    return () => { dead = true; if (handle) handle.remove(); };
  }, []);

  const saveProfile = async (p) => {
    const first = !profile;
    await store.setKv(PROFILE_KEY, p);
    if (first) await store.logWeight(dayKey(), p.weightKg);
    setEditing(false); await refresh();
  };

  if (!store || profile === undefined) return <Spinner />;
  if (!profile || editing) return <Onboarding initial={profile} onSave={saveProfile} onCancel={profile ? () => setEditing(false) : null} />;

  return (
    <div className="mx-auto flex h-full max-w-md flex-col">
      <main className="flex-1 overflow-y-auto safe-top">
        <Suspense fallback={<Spinner />}>
          {tab === 'home' ? <Home store={store} profile={profile} current={current} dataTick={tick} onStart={setSession} /> : null}
          {tab === 'progress' ? <Progress store={store} profile={profile} dataTick={tick} onChanged={() => refresh()} /> : null}
          {tab === 'settings' ? <Settings store={store} settings={settings} onSettings={setSettings} onEditProfile={() => setEditing(true)} onWiped={async () => { setTab('home'); await refresh(); }} /> : null}
          {session ? <Player session={session} settings={settings} store={store} onClose={() => { setSession(null); refresh(); }} /> : null}
        </Suspense>
      </main>
      <nav className="grid grid-cols-3 border-t border-line bg-panel safe-bottom">
        {TABS.map(([k, label, icon]) => (
          <button key={k} onClick={() => setTab(k)} className={`py-3 text-sm ${tab === k ? 'text-accent font-semibold' : 'text-slate-400'}`}>
            <div className="text-xl">{icon}</div>{label}
          </button>
        ))}
      </nav>
      {toast ? <div className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-100 px-4 py-2 text-sm text-ink">{toast}</div> : null}
    </div>
  );
}
