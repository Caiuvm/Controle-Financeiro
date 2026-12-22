import { memo } from 'react';
import { formatMoney, formatPercent } from '../../utils/format';

const R = 70;
const C = 2 * Math.PI * R;

/** Rosca de participação por categoria. data: [{ categoria_nome, categoria_cor, total, percentual }] */
function DonutChart({ data, centerLabel = 'Total', mostrarValores = false }) {
  const total = data.reduce((s, d) => s + Number(d.total), 0);
  let offset = 0;

  return (
    <div className="donut">
      <svg viewBox="0 0 200 200" role="img" aria-label="Distribuição por categoria">
        <circle cx="100" cy="100" r={R} className="donut__track" />
        {data.map((d) => {
          const len = (Number(d.total) / (total || 1)) * C;
          const seg = (
            <circle key={d.categoria_id} cx="100" cy="100" r={R} fill="none" stroke={d.categoria_cor}
              strokeWidth="20" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-offset}
              transform="rotate(-90 100 100)">
              <title>{`${d.categoria_nome}: ${formatMoney(d.total)} (${formatPercent(d.percentual)})`}</title>
            </circle>
          );
          offset += len;
          return seg;
        })}
        <text x="100" y="94" textAnchor="middle" className="donut__label">{centerLabel}</text>
        <text x="100" y="116" textAnchor="middle" className="donut__value">{formatMoney(total)}</text>
      </svg>
      <ul className={`donut__legend ${mostrarValores ? 'donut__legend--valores' : ''}`}>
        {data.map((d) => (
          <li key={d.categoria_id}>
            <i style={{ background: d.categoria_cor }} />
            <span className="truncate">{d.categoria_nome}</span>
            {mostrarValores && <span className="muted">{formatMoney(d.total)}</span>}
            <strong>{formatPercent(d.percentual)}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default memo(DonutChart);
