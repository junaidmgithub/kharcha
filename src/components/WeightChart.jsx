import React from 'react';
import { shortDate } from '../core/dates.js';

// Offline SVG line chart: weight log vs a dashed target line.
export default function WeightChart({ weights, targetKg }) {
  const W = 320, H = 170, L = 34, R = 10, T = 12, B = 24;
  if (!weights.length) return <div className="flex h-40 items-center justify-center text-slate-400">Log your weight to see the chart.</div>;
  const vals = weights.map((w) => w.kg).concat(targetKg);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  const pad = Math.max(1, (hi - lo) * 0.15); lo -= pad; hi += pad;
  const x = (i) => (weights.length === 1 ? (L + W - R) / 2 : L + (i * (W - L - R)) / (weights.length - 1));
  const y = (v) => T + ((hi - v) * (H - T - B)) / (hi - lo);
  const pts = weights.map((w, i) => `${x(i).toFixed(1)},${y(w.kg).toFixed(1)}`).join(' ');
  const ticks = [lo + pad, (lo + hi) / 2, hi - pad];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Weight chart">
      {ticks.map((t, i) => (<g key={i}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#22304D" strokeWidth="1" /><text x={L - 4} y={y(t) + 3} fontSize="9" fill="#94A3B8" textAnchor="end">{t.toFixed(0)}</text></g>))}
      <line x1={L} x2={W - R} y1={y(targetKg)} y2={y(targetKg)} stroke="#F59E0B" strokeWidth="1.5" strokeDasharray="5 4" />
      <text x={W - R} y={y(targetKg) - 4} fontSize="9" fill="#F59E0B" textAnchor="end">target {targetKg} kg</text>
      {weights.length > 1 ? <polyline points={pts} fill="none" stroke="#34D399" strokeWidth="2.5" strokeLinejoin="round" /> : null}
      {weights.map((w, i) => <circle key={w.day} cx={x(i)} cy={y(w.kg)} r="3.5" fill="#34D399" />)}
      <text x={L} y={H - 6} fontSize="9" fill="#94A3B8">{shortDate(weights[0].day)}</text>
      {weights.length > 1 ? <text x={W - R} y={H - 6} fontSize="9" fill="#94A3B8" textAnchor="end">{shortDate(weights[weights.length - 1].day)}</text> : null}
    </svg>
  );
}
