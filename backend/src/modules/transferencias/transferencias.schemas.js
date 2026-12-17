import { z } from 'zod';
import { isoDate, optionalText, positiveMoney, uuid } from '../../utils/validators.js';

export const transferenciaSchema = z
  .object({
    contaOrigemId: uuid,
    contaDestinoId: uuid,
    valor: positiveMoney,
    data: isoDate,
    descricao: optionalText(120),
  })
  .refine((t) => t.contaOrigemId !== t.contaDestinoId, {
    message: 'As contas de origem e destino devem ser diferentes.',
    path: ['contaDestinoId'],
  });

export const listarQuery = z
  .object({
    contaId: uuid.optional(),
    inicio: isoDate.optional(),
    fim: isoDate.optional(),
    pagina: z.coerce.number().int().min(1).default(1),
    limite: z.coerce.number().int().min(1).max(100).default(20),
  });
