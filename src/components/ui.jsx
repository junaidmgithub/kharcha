import React from 'react';

export const Card = ({ className = '', children }) => <div className={`rounded-2xl bg-panel border border-line p-4 ${className}`}>{children}</div>;

export const Btn = ({ kind = 'primary', className = '', ...p }) => {
  const k = {
    primary: 'bg-accent text-ink font-bold', ghost: 'bg-panel border border-line text-slate-100',
    danger: 'bg-red-500/15 border border-red-400/40 text-red-300', warm: 'bg-warm text-ink font-bold',
  }[kind];
  return <button {...p} className={`rounded-2xl px-4 py-3 text-base disabled:opacity-40 ${k} ${className}`} />;
};

export const Seg = ({ value, onChange, options }) => (
  <div className="flex gap-1 rounded-xl bg-ink border border-line p-1">
    {options.map(([v, label]) => (
      <button key={v} onClick={() => onChange(v)} className={`flex-1 rounded-lg py-2 text-sm ${value === v ? 'bg-accent text-ink font-semibold' : 'text-slate-300'}`}>{label}</button>
    ))}
  </div>
);

export const Toggle = ({ on, onChange, label }) => (
  <button onClick={() => onChange(!on)} className="flex w-full items-center justify-between py-2" role="switch" aria-checked={on}>
    <span>{label}</span>
    <span className={`h-7 w-12 rounded-full p-1 transition ${on ? 'bg-accent' : 'bg-line'}`}>
      <span className={`block h-5 w-5 rounded-full bg-white transition ${on ? 'translate-x-5' : ''}`} />
    </span>
  </button>
);

export const Field = ({ label, error, children }) => (
  <label className="block">
    <span className="text-sm text-slate-400">{label}</span>
    {children}
    {error ? <span className="mt-1 block text-xs text-red-300">{error}</span> : null}
  </label>
);

export const inputCls = 'mt-1 w-full rounded-xl bg-ink border border-line px-3 py-3 text-lg outline-none focus:border-accent';

export const Modal = ({ title, children, actions }) => (
  <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center">
    <div className="w-full max-w-sm rounded-2xl bg-panel border border-line p-5">
      <div className="text-lg font-semibold">{title}</div>
      <div className="mt-2 text-slate-300">{children}</div>
      <div className="mt-4 flex gap-2">{actions}</div>
    </div>
  </div>
);

export const Spinner = () => <div className="p-8 text-center text-slate-400">Loading…</div>;
