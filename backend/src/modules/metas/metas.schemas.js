import { z } from 'zod';
import { isoDate, money, optionalText, positiveMoney, signedMoney } from '../../utils/validators.js';

export const metaSchema = z.object({
  nome: z.string().trim().min(1, 'Informe o nome da meta.').max(80),
  valorAlvo: positiveMoney,
  valorAcumulado: money.default('0'),
  dataPrevista: isoDate.optional().nullable().transform((v) => v ?? null),
  descricao: optionalText(255),
});

/** Aporte positivo soma; negativo representa resgate. */
export const aporteSchema = z.object({
  valor: signedMoney.refine((v) => Number(v) !== 0, 'O valor do aporte não pode ser zero.'),
});
