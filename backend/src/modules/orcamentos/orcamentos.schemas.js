import { z } from 'zod';
import { positiveMoney, uuid, yearMonth } from '../../utils/validators.js';

export const orcamentoSchema = z.object({
  categoriaId: uuid,
  mes: yearMonth,
  valorLimite: positiveMoney,
});

export const atualizarSchema = z.object({ valorLimite: positiveMoney });
export const listarQuery = z.object({ mes: yearMonth.optional() });
export const copiarSchema = z
  .object({ de: yearMonth, para: yearMonth })
  .refine((c) => c.de !== c.para, { message: 'Escolha meses diferentes.', path: ['para'] });
