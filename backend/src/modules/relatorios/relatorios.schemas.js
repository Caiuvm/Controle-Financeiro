import { z } from 'zod';
import { isoDate } from '../../utils/validators.js';

const MAX_DIAS = 3700; // ~10 anos, evita consultas desproporcionais

export const periodoQuery = z
  .object({
    inicio: isoDate.optional(),
    fim: isoDate.optional(),
    tipo: z.enum(['receita', 'despesa']).optional(),
  })
  .refine((p) => !p.inicio || !p.fim || p.inicio <= p.fim, {
    message: 'A data inicial deve ser anterior ou igual à final.',
    path: ['inicio'],
  })
  .refine((p) => !p.inicio || !p.fim || (Date.parse(p.fim) - Date.parse(p.inicio)) / 86_400_000 <= MAX_DIAS, {
    message: 'O período máximo de consulta é de 10 anos.',
    path: ['fim'],
  });
