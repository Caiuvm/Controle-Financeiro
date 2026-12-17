import { z } from 'zod';
import { isoDate, optionalText, positiveMoney, uuid } from '../../utils/validators.js';

const tipo = z.enum(['receita', 'despesa'], { message: 'Tipo deve ser receita ou despesa.' });
const status = z.enum(['pendente', 'efetivada'], { message: 'Status inválido.' });

/**
 * data            -> data de recebimento (receita) / vencimento (despesa)
 * dataEfetivacao  -> data do recebimento/pagamento efetivo (obrigatória se efetivada)
 */
const base = z.object({
  descricao: z.string().trim().min(1, 'Informe a descrição.').max(120),
  valor: positiveMoney, // RN08
  categoriaId: uuid,
  contaId: uuid,
  data: isoDate,
  status,
  dataEfetivacao: isoDate.optional().nullable(),
  observacoes: optionalText(500),
});

const normalizeEfetivacao = (m) => ({
  ...m,
  dataEfetivacao: m.status === 'efetivada' ? (m.dataEfetivacao ?? m.data) : null,
});

export const criarSchema = base.extend({ tipo }).transform(normalizeEfetivacao);
export const atualizarSchema = base.transform(normalizeEfetivacao);

export const statusSchema = z
  .object({ status, dataEfetivacao: isoDate.optional().nullable() })
  .transform((s) => ({ ...s, dataEfetivacao: s.status === 'efetivada' ? s.dataEfetivacao ?? null : null }));

export const listarQuery = z
  .object({
    tipo: tipo.optional(),
    status: z.enum(['pendente', 'efetivada', 'vencida']).optional(),
    categoriaId: uuid.optional(),
    contaId: uuid.optional(),
    inicio: isoDate.optional(),
    fim: isoDate.optional(),
    busca: z.string().trim().max(100).optional(),
    pagina: z.coerce.number().int().min(1).default(1),
    limite: z.coerce.number().int().min(1).max(100).default(20),
  })
  .refine((q) => !q.inicio || !q.fim || q.inicio <= q.fim, {
    message: 'A data inicial deve ser anterior ou igual à final.',
    path: ['inicio'],
  });
