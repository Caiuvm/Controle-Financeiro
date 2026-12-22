const pad = (n) => String(n).padStart(2, '0');
export const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const hoje = () => toISO(new Date());
export const mesAtual = () => hoje().slice(0, 7);

export function addMonths(ym, n) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

/** Primeiro e último dia de um mês "AAAA-MM". */
export function limitesDoMes(ym) {
  const [y, m] = ym.split('-').map(Number);
  return { inicio: `${ym}-01`, fim: toISO(new Date(y, m, 0)) };
}

/** "AAAA-MM" quando o período é exatamente um mês; senão, null. */
export function mesDoPeriodo({ inicio, fim }) {
  const ym = inicio?.slice(0, 7);
  return ym && limitesDoMes(ym).inicio === inicio && limitesDoMes(ym).fim === fim ? ym : null;
}

/** Todo o histórico, sem limite de datas (só nas listagens). */
export const PERIODO_TUDO = { preset: 'tudo', inicio: '', fim: '' };

export const PERIODOS = {
  mes: 'Este mês',
  proximoMes: 'Próximo mês',
  mesPassado: 'Mês passado',
  trimestre: 'Últimos 3 meses',
  semestre: 'Últimos 6 meses',
  ano: 'Este ano',
  personalizado: 'Personalizado',
};

export function periodoPreset(preset) {
  const n = new Date();
  const y = n.getFullYear();
  const m = n.getMonth();
  const range = (a, b) => ({ inicio: toISO(a), fim: toISO(b) });
  switch (preset) {
    case 'proximoMes': return range(new Date(y, m + 1, 1), new Date(y, m + 2, 0));
    case 'mesPassado': return range(new Date(y, m - 1, 1), new Date(y, m, 0));
    case 'trimestre': return range(new Date(y, m - 2, 1), new Date(y, m + 1, 0));
    case 'semestre': return range(new Date(y, m - 5, 1), new Date(y, m + 1, 0));
    case 'ano': return range(new Date(y, 0, 1), new Date(y, 11, 31));
    case 'mes':
    default: return range(new Date(y, m, 1), new Date(y, m + 1, 0));
  }
}
