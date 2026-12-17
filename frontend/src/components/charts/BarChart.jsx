import { memo } from 'react';
import { formatCompact, formatMoney, formatMonth } from '../../utils/format';

const W = 640;
const H = 260;
const PAD = { top: 16, right: 8, bottom: 28, left: 48 };

/** Gráfico de barras agrupadas receitas x despesas por mês (SVG leve, sem dependências). */
function BarChart({ data }) {
  const max = Math.max(1, ...data.flatMap((d) => [Number(d.receitas), Number(d.despesas)]));
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const slot = innerW / Math.max(1, data.length);
  const barW = Math.min(28, slot / 3);
  const y = (v) => PAD.top + innerH - (Number(v) / max) * innerH;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);

  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Receitas e despesas por mês">
        {ticks.map((t) => (
          <g key={t} className="chart__grid">
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} />
            <text x={PAD.left - 6} y={y(t)} dy="0.32em" textAnchor="end">{formatCompact(t)}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const cx = PAD.left + slot * i + slot / 2;
          return (
            <g key={d.mes}>
              <rect className="chart__bar--receita" x={cx - barW - 2} y={y(d.receitas)} width={barW}
                height={Math.max(0, PAD.top + innerH - y(d.receitas))} rx="3">
                <title>{`${formatMonth(d.mes)} — Receitas: ${formatMoney(d.receitas)}`}</title>
              </rect>
              <rect className="chart__bar--despesa" x={cx + 2} y={y(d.despesas)} width={barW}
                height={Math.max(0, PAD.top + innerH - y(d.despesas))} rx="3">
                <title>{`${formatMonth(d.mes)} — Despesas: ${formatMoney(d.despesas)}`}</title>
              </rect>
              <text className="chart__label" x={cx} y={H - 8} textAnchor="middle">{formatMonth(d.mes)}</text>
            </g>
          );
        })}
      </svg>
      <figcaption className="chart__legend">
        <span><i className="legend legend--receita" />Receitas</span>
        <span><i className="legend legend--despesa" />Despesas</span>
      </figcaption>
    </figure>
  );
}

export default memo(BarChart);
