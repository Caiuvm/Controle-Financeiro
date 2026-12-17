const pad = (n) => String(n).padStart(2, '0');

export const toISODate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const today = () => toISODate(new Date());

/** Período padrão: mês corrente. */
export function resolvePeriodo({ inicio, fim } = {}) {
  const now = new Date();
  return {
    inicio: inicio ?? toISODate(new Date(now.getFullYear(), now.getMonth(), 1)),
    fim: fim ?? toISODate(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
  };
}

/**
 * Período imediatamente anterior. Se o período cobre meses inteiros
 * (ex.: 01/12 a 31/12), compara com o mesmo número de meses anteriores;
 * caso contrário, usa a mesma quantidade de dias.
 */
export function periodoAnterior({ inicio, fim }) {
  const ini = new Date(`${inicio}T00:00:00`);
  const end = new Date(`${fim}T00:00:00`);
  const fimDeMes = new Date(end.getFullYear(), end.getMonth() + 1, 0).getDate() === end.getDate();
  if (ini.getDate() === 1 && fimDeMes) {
    const meses = (end.getFullYear() - ini.getFullYear()) * 12 + (end.getMonth() - ini.getMonth()) + 1;
    return {
      inicio: toISODate(new Date(ini.getFullYear(), ini.getMonth() - meses, 1)),
      fim: toISODate(new Date(ini.getFullYear(), ini.getMonth(), 0)),
    };
  }
  const dias = Math.round((end - ini) / 86_400_000) + 1;
  const novoFim = new Date(ini);
  novoFim.setDate(novoFim.getDate() - 1);
  const novoIni = new Date(novoFim);
  novoIni.setDate(novoIni.getDate() - dias + 1);
  return { inicio: toISODate(novoIni), fim: toISODate(novoFim) };
}

export const firstDayOfMonth = (ym) => `${ym}-01`;
