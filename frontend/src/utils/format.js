const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const compact = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto',
  'setembro', 'outubro', 'novembro', 'dezembro'];

/** Os valores chegam da API como string decimal; a conversão para Number é apenas para exibição. */
export const formatMoney = (v) => brl.format(Number(v ?? 0));
/** Sem os centavos quando são zero: "R$ 750", "R$ 420,50". */
export const formatMoneyCurto = (v) => formatMoney(v).replace(/,00$/, '');
export const formatCompact = (v) => compact.format(Number(v ?? 0));
export const formatDate = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '—');
export const formatMonth = (ym) => {
  const [y, m] = ym.split('-');
  return `${MESES[Number(m) - 1]}/${y.slice(2)}`;
};
export const formatMonthLong = (ym) => {
  const [y, m] = ym.split('-');
  const nome = MESES_LONGOS[Number(m) - 1];
  return `${nome[0].toUpperCase()}${nome.slice(1)} de ${y}`;
};
export const formatPercent = (v) => `${Number(v ?? 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;

/** "1.234,56" | "1.234" | "1234.56" -> "1234.56" (string, sem perda de precisão). */
export function parseMoneyInput(text) {
  const s = String(text ?? '').trim().replace(/\s|R\$/g, '');
  if (!s) return '';
  if (s.includes(',')) return s.replace(/\./g, '').replace(',', '.');
  // Sem vírgula, "2.000" é dois mil (separador de milhar), não 2 reais.
  if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) return s.replace(/\./g, '');
  return s;
}

/** "1234.50" -> "1234,50" para preencher inputs. */
export const toMoneyInput = (v) => (v == null || v === '' ? '' : String(v).replace('.', ','));

export const TIPOS_CONTA = {
  dinheiro: 'Dinheiro em espécie',
  corrente: 'Conta corrente',
  poupanca: 'Conta poupança',
  carteira_digital: 'Carteira digital',
  investimento: 'Investimentos',
  outro: 'Outro',
};
