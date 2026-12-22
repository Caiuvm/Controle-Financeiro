import { PERIODOS, PERIODO_TUDO, addMonths, limitesDoMes, mesAtual, mesDoPeriodo, periodoPreset } from '../utils/dates';
import { formatDate, formatMonthLong } from '../utils/format';
import Icon from './Icon';

const MESES_COM_NOME = { mes: 0, proximoMes: 1, mesPassado: -1 };

export const periodoDoMes = (ym) => ({ preset: 'mes', ...limitesDoMes(ym) });
export const periodoInicial = () => periodoDoMes(mesAtual());

export function descreverPeriodo(p) {
  const mes = mesDoPeriodo(p);
  if (mes) return formatMonthLong(mes);
  return p.inicio ? `${formatDate(p.inicio)} a ${formatDate(p.fim)}` : 'Todo o período';
}

/** Seletor de período com setas de mês, atalhos e intervalo personalizado (RF02.8 / RF10.2). */
export default function PeriodFilter({ value, onChange, permiteTudo = false }) {
  const personalizado = value.preset === 'personalizado';
  const mes = personalizado ? null : mesDoPeriodo(value);
  const comNome = mes && Object.keys(MESES_COM_NOME).find((k) => addMonths(mesAtual(), MESES_COM_NOME[k]) === mes);
  const selecionado = mes ? (comNome ?? 'outroMes') : value.preset;

  const choose = (p) => {
    if (p === 'outroMes') return;
    if (p === 'tudo') onChange(PERIODO_TUDO);
    else if (p === 'personalizado') onChange({ ...(value.inicio ? value : periodoInicial()), preset: p });
    else onChange({ preset: p, ...periodoPreset(p) });
  };

  return (
    <div className="period">
      <div className="period__main">
        {mes && (
          <button type="button" className="btn-icon" aria-label="Mês anterior" onClick={() => onChange(periodoDoMes(addMonths(mes, -1)))}>
            <Icon name="left" />
          </button>
        )}
        <select aria-label="Período" value={selecionado} onChange={(e) => choose(e.target.value)}>
          {selecionado === 'outroMes' && <option value="outroMes">{formatMonthLong(mes)}</option>}
          {Object.entries(PERIODOS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          {permiteTudo && <option value="tudo">Todo o período</option>}
        </select>
        {mes && (
          <button type="button" className="btn-icon" aria-label="Mês seguinte" onClick={() => onChange(periodoDoMes(addMonths(mes, 1)))}>
            <Icon name="right" />
          </button>
        )}
      </div>
      {personalizado && (
        <>
          <input type="date" aria-label="Data inicial" value={value.inicio} max={value.fim}
            onChange={(e) => e.target.value && onChange({ ...value, inicio: e.target.value })} />
          <input type="date" aria-label="Data final" value={value.fim} min={value.inicio}
            onChange={(e) => e.target.value && onChange({ ...value, fim: e.target.value })} />
        </>
      )}
    </div>
  );
}
