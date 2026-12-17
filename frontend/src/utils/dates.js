const pad = (n) => String(n).padStart(2, '0');
export const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const hoje = () => toISO(new Date());
export const mesAtual = () => hoje().slice(0, 7);

export function addMonths(ym, n) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export const PERIODOS = {
  mes: 'Este mês',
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
    case 'mesPassado': return range(new Date(y, m - 1, 1), new Date(y, m, 0));
    case 'trimestre': return range(new Date(y, m - 2, 1), new Date(y, m + 1, 0));
    case 'semestre': return range(new Date(y, m - 5, 1), new Date(y, m + 1, 0));
    case 'ano': return range(new Date(y, 0, 1), new Date(y, 11, 31));
    case 'mes':
    default: return range(new Date(y, m, 1), new Date(y, m + 1, 0));
  }
}
