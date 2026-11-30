import React, {useMemo, useState} from 'react';
import type {AdCampaignRow} from '../types';
import {formatARS, formatNumber} from '../utils/formatters';

interface EvolutionChartProps {
  campaigns: AdCampaignRow[];
}

interface PeriodPoint {
  key: string;
  label: string;
  spend: number;
  leads: number;
}

function getWeekBucket(isoDate: string): {key: string; label: string} {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const day = dt.getUTCDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diffToMonday);
  const wy = dt.getUTCFullYear();
  const wm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const wd = String(dt.getUTCDate()).padStart(2, '0');
  const key = `${wy}-${wm}-${wd}`;
  const label = `Sem ${wd}/${wm}`;
  return {key, label};
}

const MONTHS_ES = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
];

function getMonthBucket(isoDate: string): {key: string; label: string} {
  const [y, m] = isoDate.split('-');
  const mIdx = Math.max(0, Math.min(11, Number(m) - 1));
  return {
    key: `${y}-${m}`,
    label: `${MONTHS_ES[mIdx]} ${y.slice(2)}`,
  };
}

export const EvolutionChart: React.FC<EvolutionChartProps> = ({campaigns}) => {
  const [granularity, setGranularity] = useState<'weekly' | 'monthly'>('weekly');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const points: PeriodPoint[] = useMemo(() => {
    const map = new Map<string, PeriodPoint>();
    for (const c of campaigns) {
      const bucket =
        granularity === 'weekly' ? getWeekBucket(c.date) : getMonthBucket(c.date);
      const prev = map.get(bucket.key) || {
        key: bucket.key,
        label: bucket.label,
        spend: 0,
        leads: 0,
      };
      prev.spend += c.spend;
      prev.leads += c.leads;
      map.set(bucket.key, prev);
    }
    return Array.from(map.values())
      .sort((a, b) => a.key.localeCompare(b.key))
      .slice(-8);
  }, [campaigns, granularity]);

  const maxSpend = Math.max(1, ...points.map((p) => p.spend));
  const maxLeads = Math.max(1, ...points.map((p) => p.leads));

  // SVG coordinate space
  const W = 720;
  const H = 250;
  const padL = 68;
  const padR = 46;
  const padT = 22;
  const padB = 36;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const stepX = points.length > 0 ? plotW / points.length : plotW;
  const barW = Math.min(40, Math.max(14, stepX * 0.44));

  const linePath = points
    .map((p, i) => {
      const cx = padL + stepX * i + stepX / 2;
      const cy = padT + plotH - (p.leads / maxLeads) * plotH;
      return `${i === 0 ? 'M' : 'L'} ${cx.toFixed(1)} ${cy.toFixed(1)}`;
    })
    .join(' ');

  const hoveredPoint = hoveredIdx !== null ? points[hoveredIdx] : null;

  return (
    <section className="bg-white border border-[#E5E0D8] rounded-xl p-5 md:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div>
          <h3 className="font-serif text-xl font-semibold text-[#111111]">
            Evolución de inversión y leads
          </h3>
          <p className="text-xs text-[#5C5953] mt-0.5">
            Barras negras: inversión ARS · Línea dorada: conversaciones y conversiones
          </p>
        </div>

        <div className="inline-flex items-center p-1 bg-[#F3F0EA] rounded-lg self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setGranularity('weekly')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              granularity === 'weekly'
                ? 'bg-[#111111] text-white'
                : 'text-[#5C5953] hover:text-[#111111]'
            }`}
          >
            Semanal
          </button>
          <button
            type="button"
            onClick={() => setGranularity('monthly')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              granularity === 'monthly'
                ? 'bg-[#111111] text-white'
                : 'text-[#5C5953] hover:text-[#111111]'
            }`}
          >
            Mensual
          </button>
        </div>
      </div>

      {points.length === 0 ? (
        <div className="h-[230px] flex items-center justify-center text-sm text-[#5C5953] border border-dashed border-[#E5E0D8] rounded-lg">
          No hay campañas en el rango seleccionado para graficar.
        </div>
      ) : (
        <div className="relative">
          {hoveredPoint && (
            <div className="mb-3 flex flex-wrap items-center gap-4 text-xs bg-[#FAF9F7] border border-[#E5E0D8] rounded-lg px-3 py-2">
              <span className="font-semibold text-[#111111]">{hoveredPoint.label}</span>
              <span className="text-[#5C5953]">·</span>
              <span className="tabular-nums text-[#111111]">
                Inversión: <strong>{formatARS(hoveredPoint.spend)}</strong>
              </span>
              <span className="text-[#5C5953]">·</span>
              <span className="tabular-nums text-[#8A6A24]">
                Leads: <strong>{formatNumber(hoveredPoint.leads)}</strong>
              </span>
              <span className="text-[#5C5953]">·</span>
              <span className="tabular-nums text-[#5C5953]">
                CPL:{' '}
                {hoveredPoint.leads > 0
                  ? formatARS(hoveredPoint.spend / hoveredPoint.leads)
                  : '—'}
              </span>
            </div>
          )}

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="w-full min-w-[460px] h-auto select-none"
              role="img"
              aria-label="Gráfico de evolución de inversión y leads"
            >
              {/* Horizontal grid lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = padT + plotH - t * plotH;
                const spendTick = maxSpend * t;
                const leadTick = Math.round(maxLeads * t);
                return (
                  <g key={t}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={W - padR}
                      y2={y}
                      stroke="#EDE9E1"
                      strokeWidth="1"
                    />
                    <text
                      x={padL - 8}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-[#5C5953] text-[10px]"
                      style={{fontFamily: 'var(--font-mono)'}}
                    >
                      {spendTick >= 1000000
                        ? `$${(spendTick / 1000000).toFixed(1)}M`
                        : spendTick >= 1000
                          ? `$${Math.round(spendTick / 1000)}k`
                          : '$0'}
                    </text>
                    <text
                      x={W - padR + 8}
                      y={y + 4}
                      textAnchor="start"
                      className="fill-[#8A6A24] text-[10px]"
                      style={{fontFamily: 'var(--font-mono)'}}
                    >
                      {leadTick}
                    </text>
                  </g>
                );
              })}

              {/* Spend bars */}
              {points.map((p, i) => {
                const cx = padL + stepX * i + stepX / 2;
                const barH = Math.max(2, (p.spend / maxSpend) * plotH);
                const x = cx - barW / 2;
                const y = padT + plotH - barH;
                const isHovered = hoveredIdx === i;

                return (
                  <g
                    key={p.key}
                    onMouseEnter={() => setHoveredIdx(i)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={padL + stepX * i}
                      y={padT}
                      width={stepX}
                      height={plotH}
                      fill={isHovered ? '#F6F1E5' : 'transparent'}
                      opacity={0.7}
                    />
                    <rect
                      x={x}
                      y={y}
                      width={barW}
                      height={barH}
                      rx={3}
                      fill={isHovered ? '#2B2926' : '#111111'}
                    />
                    <text
                      x={cx}
                      y={H - 12}
                      textAnchor="middle"
                      className="fill-[#5C5953] text-[11px]"
                    >
                      {p.label}
                    </text>
                  </g>
                );
              })}

              {/* Leads gold line */}
              {points.length > 1 && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="#B08A38"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Leads data points */}
              {points.map((p, i) => {
                const cx = padL + stepX * i + stepX / 2;
                const cy = padT + plotH - (p.leads / maxLeads) * plotH;
                const isHovered = hoveredIdx === i;
                return (
                  <g
                    key={`pt-${p.key}`}
                    onMouseEnter={() => setHoveredIdx(i)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isHovered ? 6 : 4.5}
                      fill="#FFFFFF"
                      stroke="#B08A38"
                      strokeWidth="2.5"
                    />
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      )}
    </section>
  );
};
