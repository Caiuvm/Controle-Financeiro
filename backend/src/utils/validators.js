import { z } from 'zod';

const MONEY_RE = /^\d{1,12}(\.\d{1,2})?$/;
const SIGNED_MONEY_RE = /^-?\d{1,12}(\.\d{1,2})?$/;

/** Normaliza número/string ("1234,5" | 1234.5) para string decimal "1234.5". */
const normalizeMoney = (v) => String(v).trim().replace(',', '.');

const moneyString = (re) => z
  .union([z.string(), z.number()])
  .transform(normalizeMoney)
  .refine((v) => re.test(v), 'Valor monetário inválido (use até 2 casas decimais).');

/** Valores monetários trafegam como string para não perder precisão (RNF11). */
export const money = moneyString(MONEY_RE);
export const signedMoney = moneyString(SIGNED_MONEY_RE);
export const positiveMoney = money.refine((v) => Number(v) > 0, 'O valor deve ser maior que zero.');

export const uuid = z.string().uuid('Identificador inválido.');

export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida (use AAAA-MM-DD).')
  .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v),
    'Data inválida.');

export const yearMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Mês inválido (use AAAA-MM).');

export const optionalText = (max) => z
  .string()
  .trim()
  .max(max)
  .optional()
  .nullable()
  .transform((v) => (v ? v : null));

export const idParams = z.object({ id: uuid });

export const periodoQuery = z
  .object({ inicio: isoDate.optional(), fim: isoDate.optional() })
  .refine((p) => !p.inicio || !p.fim || p.inicio <= p.fim, {
    message: 'A data inicial deve ser anterior ou igual à final.',
    path: ['inicio'],
  });

export const booleanQuery = z
  .enum(['true', 'false'])
  .transform((v) => v === 'true');
