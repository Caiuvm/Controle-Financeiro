import { memo } from 'react';
import { formatCompact, formatMoney, formatMonth } from '../../utils/format';

const W = 640;
const H = 240;
const PAD = { top: 16, right: 12, bottom: 28, left: 52 };

/** Linha de evolução do saldo. data: [{ mes, saldo }] */
function LineChart({ data }) {
  const values = data.map((d) => Number(d.saldo));
  const min = Math.min(0, ...values);
  const max = Math.max(1, ...values);
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const x = (i) => PAD.left + (data.length <= 1 ? innerW / 2 : (i / (data.length - 1)) * innerW);
  const y = (v) => PAD.top + innerH - ((v - min) / (max - min || 1)) * innerH;
  const points = values.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  const area = `${x(0)},${y(min)} ${points} ${x(values.length - 1)},${y(min)}`;
  const ticks = [0, 0.5, 1].map((t) => min + t * (max - min));
  const step = Math.ceil(data.length / 8);

  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Evolução do saldo">
        {ticks.map((t) => (
          <g key={t} className="chart__grid">
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} />
            <text x={PAD.left - 6} y={y(t)} dy="0.32em" textAnchor="end">{formatCompact(t)}</text>
          </g>
        ))}
        <polygon points={area} className="chart__area" />
        <polyline points={points} className="chart__line" />
        {data.map((d, i) => (
          <g key={d.mes}>
            <circle cx={x(i)} cy={y(values[i])} r="4" className="chart__point">
              <title>{`${formatMonth(d.mes)}: ${formatMoney(d.saldo)}`}</title>
            </circle>
            {i % step === 0 && (
              <text className="chart__label" x={x(i)} y={H - 8} textAnchor="middle">{formatMonth(d.mes)}</text>
            )}
          </g>
        ))}
      </svg>
    </figure>
  );
}

export default memo(LineChart);
