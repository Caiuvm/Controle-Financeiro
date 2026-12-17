import { useState } from 'react';
import { PERIODOS, periodoPreset } from '../utils/dates';

/** Seletor de período com atalhos e intervalo personalizado (RF02.8 / RF10.2). */
export default function PeriodFilter({ value, onChange }) {
  const [preset, setPreset] = useState(value.preset ?? 'mes');

  const choose = (p) => {
    setPreset(p);
    if (p !== 'personalizado') onChange({ preset: p, ...periodoPreset(p) });
  };

  return (
    <div className="period">
      <select aria-label="Período" value={preset} onChange={(e) => choose(e.target.value)}>
        {Object.entries(PERIODOS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
      </select>
      {preset === 'personalizado' && (
        <>
          <input type="date" aria-label="Data inicial" value={value.inicio} max={value.fim}
            onChange={(e) => e.target.value && onChange({ ...value, preset, inicio: e.target.value })} />
          <input type="date" aria-label="Data final" value={value.fim} min={value.inicio}
            onChange={(e) => e.target.value && onChange({ ...value, preset, fim: e.target.value })} />
        </>
      )}
    </div>
  );
}

export const periodoInicial = () => ({ preset: 'mes', ...periodoPreset('mes') });
