import React, { useState } from 'react';
import { monthGrid } from '../core/stats.js';
import { MONTHS } from '../core/dates.js';

export default function Calendar({ days }) {
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const cells = monthGrid(ym.y, ym.m, days);
  const move = (d) => setYm((p) => { const n = new Date(p.y, p.m + d, 1); return { y: n.getFullYear(), m: n.getMonth() }; });
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <button onClick={() => move(-1)} className="h-10 w-10 rounded-xl bg-ink border border-line" aria-label="Previous month">‹</button>
        <div className="font-semibold">{MONTHS[ym.m]} {ym.y}</div>
        <button onClick={() => move(1)} className="h-10 w-10 rounded-xl bg-ink border border-line" aria-label="Next month">›</button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-slate-400">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <div key={i}>{d}</div>)}</div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((c) => (
          <div key={c.day} data-done={c.done ? '1' : '0'}
            className={`flex aspect-square items-center justify-center rounded-lg text-sm ${c.done ? 'bg-accent text-ink font-bold' : c.inMonth ? 'bg-ink text-slate-300' : 'text-slate-600'} ${c.today ? 'ring-2 ring-warm' : ''}`}>{c.n}</div>
        ))}
      </div>
    </div>
  );
}
