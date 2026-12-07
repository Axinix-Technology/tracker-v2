import React, { useState } from 'react';

const DEFAULT_COLORS = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#14b8a6'];

function ChartTooltip({ tooltip }) {
  if (!tooltip) return null;
  return (
    <div
      className="pointer-events-none absolute z-30 bg-[var(--tracker-surface)] border border-[var(--tracker-border)] rounded-lg p-2 shadow-md text-xs"
      style={{ left: Math.min(tooltip.x + 12, 240), top: Math.max(tooltip.y - 16, 4) }}
    >
      <p className="font-semibold text-[var(--tracker-ink)] mb-1">{tooltip.label}</p>
      <div className="space-y-0.5">
        {tooltip.items.map((item, idx) => (
          <div key={idx} className="flex items-center justify-between gap-3 text-[11px]">
            <span className="flex items-center gap-1.5 text-[var(--tracker-ink-subtle)]">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: item.color }} />
              {item.name}:
            </span>
            <span className="font-bold text-[var(--tracker-ink)]">{item.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function resolveSeriesMeta(seriesKeys, seriesPalette = {}, seriesMetaList = null) {
  if (Array.isArray(seriesMetaList) && seriesMetaList.length > 0) {
    return seriesMetaList;
  }
  return seriesKeys.map((key, idx) => ({
    key,
    name: seriesPalette[key]?.label || key,
    color: seriesPalette[key]?.color || DEFAULT_COLORS[idx % DEFAULT_COLORS.length],
  }));
}

export function SvgCartesianChart({
  data = [],
  xKey = 'label',
  seriesKeys = [],
  seriesPalette = {},
  seriesMeta = null,
  mode = 'bar',
  height = 200,
}) {
  const [tooltip, setTooltip] = useState(null);
  const series = resolveSeriesMeta(seriesKeys, seriesPalette, seriesMeta);
  const width = 560;
  const padL = 42;
  const padR = 14;
  const padT = 14;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const allValues = [];
  data.forEach((row) => {
    series.forEach((s) => allValues.push(Number(row?.[s.key] ?? 0)));
  });
  const maxVal = Math.max(1, ...allValues);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(maxVal * t));

  const count = Math.max(1, data.length);
  const stepX = plotW / count;

  return (
    <div className="relative w-full h-full select-none" onMouseLeave={() => setTooltip(null)}>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full overflow-visible">
        <defs>
          {series.map((s) => (
            <linearGradient key={s.key} id={`svg-grad-${s.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={s.color} stopOpacity="0.35" />
              <stop offset="95%" stopColor={s.color} stopOpacity="0.02" />
            </linearGradient>
          ))}
        </defs>

        {ticks.map((t, i) => {
          const y = padT + plotH - (t / maxVal) * plotH;
          return (
            <g key={i}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="var(--tracker-border)" strokeDasharray="3 3" opacity="0.6" />
              <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="10" fill="var(--tracker-ink-subtle)">
                {t >= 1000 ? `${(t / 1000).toFixed(1)}k` : t}
              </text>
            </g>
          );
        })}

        {mode === 'bar' && data.map((row, idx) => {
          const groupW = Math.min(44, stepX * 0.72);
          const barW = Math.max(4, (groupW - (series.length - 1) * 2) / Math.max(1, series.length));
          const groupX = padL + idx * stepX + (stepX - groupW) / 2;
          return (
            <g
              key={idx}
              onMouseEnter={() =>
                setTooltip({
                  x: groupX,
                  y: padT + 10,
                  label: String(row?.[xKey] ?? ''),
                  items: series.map((s) => ({ name: s.name, color: s.color, value: Number(row?.[s.key] ?? 0).toLocaleString() })),
                })
              }
            >
              {series.map((s, sIdx) => {
                const v = Math.max(0, Number(row?.[s.key] ?? 0));
                const h = (v / maxVal) * plotH;
                const x = groupX + sIdx * (barW + 2);
                const y = padT + plotH - h;
                return <rect key={s.key} x={x} y={y} width={barW} height={Math.max(1, h)} rx="3" fill={s.color} className="transition-opacity hover:opacity-80" />;
              })}
              <text x={padL + idx * stepX + stepX / 2} y={height - 10} textAnchor="middle" fontSize="9.5" fill="var(--tracker-ink-subtle)">
                {String(row?.[xKey] ?? '').slice(0, 10)}
              </text>
            </g>
          );
        })}

        {(mode === 'line' || mode === 'area') && series.map((s) => {
          const pts = data.map((row, idx) => {
            const x = data.length === 1 ? padL + plotW / 2 : padL + (idx / (data.length - 1)) * plotW;
            const v = Math.max(0, Number(row?.[s.key] ?? 0));
            const y = padT + plotH - (v / maxVal) * plotH;
            return { x, y, v, row };
          });
          const pathD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
          const areaD = pts.length > 0 ? `${pathD} L ${pts[pts.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z` : '';

          return (
            <g key={s.key}>
              {mode === 'area' && areaD && <path d={areaD} fill={`url(#svg-grad-${s.key})`} />}
              {pathD && <path d={pathD} fill="none" stroke={s.color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />}
              {pts.map((p, idx) => (
                <circle
                  key={idx}
                  cx={p.x}
                  cy={p.y}
                  r="3.5"
                  fill={s.color}
                  className="cursor-pointer"
                  onMouseEnter={() =>
                    setTooltip({
                      x: p.x,
                      y: p.y,
                      label: String(p.row?.[xKey] ?? ''),
                      items: series.map((sr) => ({ name: sr.name, color: sr.color, value: Number(p.row?.[sr.key] ?? 0).toLocaleString() })),
                    })
                  }
                />
              ))}
            </g>
          );
        })}

        {(mode === 'line' || mode === 'area') && data.map((row, idx) => {
          if (data.length > 8 && idx % Math.ceil(data.length / 6) !== 0 && idx !== data.length - 1) return null;
          const x = data.length === 1 ? padL + plotW / 2 : padL + (idx / (data.length - 1)) * plotW;
          return (
            <text key={idx} x={x} y={height - 10} textAnchor="middle" fontSize="9.5" fill="var(--tracker-ink-subtle)">
              {String(row?.[xKey] ?? '').slice(0, 10)}
            </text>
          );
        })}
      </svg>

      {series.length > 1 && (
        <div className="flex flex-wrap items-center justify-center gap-3 mt-1">
          {series.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-1.5 text-[11px] text-[var(--tracker-ink-muted)]">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: s.color }} />
              {s.name}
            </span>
          ))}
        </div>
      )}

      <ChartTooltip tooltip={tooltip} />
    </div>
  );
}

export function SvgDonutChart({ data = [], xKey = 'label', yKey = 'value', colors = DEFAULT_COLORS, size = 160 }) {
  const [hovered, setHovered] = useState(null);
  const strokeWidth = 22;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const total = data.reduce((sum, item) => sum + Math.max(0, Number(item?.[yKey] ?? 0)), 0);
  let offset = 0;

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative inline-flex items-center justify-center shrink-0">
        <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
          <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--tracker-surface-2, #f1f5f9)" strokeWidth={strokeWidth} />
          {data.map((item, idx) => {
            const val = Math.max(0, Number(item?.[yKey] ?? 0));
            const pct = total > 0 ? val / total : 0;
            const dash = pct * circumference;
            const color = colors[idx % colors.length];
            const el = (
              <circle
                key={idx}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={color}
                strokeWidth={strokeWidth}
                strokeDasharray={`${dash} ${circumference - dash}`}
                strokeDashoffset={-offset * circumference}
                className="cursor-pointer transition-opacity hover:opacity-85"
                onMouseEnter={() => setHovered({ label: item?.[xKey], val, pct: (pct * 100).toFixed(1) })}
                onMouseLeave={() => setHovered(null)}
              />
            );
            offset += pct;
            return el;
          })}
        </svg>
        <div className="absolute flex flex-col items-center text-center px-2">
          <span className="text-[18px] font-extrabold text-[var(--tracker-ink)] leading-none">
            {hovered ? hovered.val.toLocaleString() : total.toLocaleString()}
          </span>
          <span className="text-[10px] font-semibold text-[var(--tracker-ink-subtle)] mt-0.5 max-w-[80px] truncate">
            {hovered ? hovered.label : 'Total'}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
        {data.slice(0, 6).map((item, idx) => (
          <span key={idx} className="inline-flex items-center gap-1.5 text-[11px] text-[var(--tracker-ink-muted)]">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: colors[idx % colors.length] }} />
            <span className="truncate max-w-[90px]">{item?.[xKey]}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
