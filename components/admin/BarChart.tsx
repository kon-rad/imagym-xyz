"use client";

import { useState } from "react";

type Point = { date: string; value: number };

// Dependency-free SVG bar chart. One bar per day; hover or focus a bar for its value.
export default function BarChart({ data, label, unit, selected, onSelect }: { data: Point[]; label: string; unit?: string; selected?: string | null; onSelect?: (date: string) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 320, H = 110, padL = 4, padB = 16, padT = 6;
  const max = Math.max(1, ...data.map((d) => d.value));
  const n = data.length;
  const slot = (W - padL) / n;
  const bw = Math.max(1, slot * 0.72);
  const total = data.reduce((s, d) => s + d.value, 0);
  const shown = hover === null ? null : data[hover];
  const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

  return (
    <div className="adm-chart">
      <p className="adm-readout" aria-live="polite">
        {shown ? `${shown.date}: ${fmt(shown.value)}${unit ? " " + unit : ""}` : onSelect ? "Hover for the daily value, click a bar to see who" : "Hover a bar for the daily value"}
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}, daily, ${n} days, total ${fmt(total)}${unit ? " " + unit : ""}`} onMouseLeave={() => setHover(null)}>
        <line x1={padL} x2={W} y1={H - padB} y2={H - padB} stroke="var(--line)" />
        {data.map((d, i) => {
          const h = d.value === 0 ? 0 : Math.max(1.5, (d.value / max) * (H - padB - padT));
          const x = padL + i * slot + (slot - bw) / 2;
          return (
            <g key={d.date} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0} role={onSelect ? "button" : undefined} aria-pressed={onSelect ? selected === d.date : undefined} style={onSelect ? { cursor: "pointer" } : undefined}
              onClick={() => onSelect?.(d.date)} onKeyDown={(e) => { if (onSelect && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onSelect(d.date); } }} aria-label={`${d.date}: ${fmt(d.value)}`}>
              <rect x={padL + i * slot} y={0} width={slot} height={H - padB} fill="transparent" />
              <rect x={x} y={H - padB - h} width={bw} height={h} rx={bw > 4 ? 1.5 : 0} fill={hover === i || selected === d.date ? "var(--gold)" : "#7b8cff"} />
            </g>
          );
        })}
        <text x={padL} y={H - 3} className="adm-axis">{data[0]?.date.slice(5)}</text>
        <text x={W} y={H - 3} textAnchor="end" className="adm-axis">{data[n - 1]?.date.slice(5)}</text>
        <text x={W} y={10} textAnchor="end" className="adm-axis">max {fmt(max)}</text>
      </svg>
    </div>
  );
}
