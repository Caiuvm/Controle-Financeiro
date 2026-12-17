import { z } from 'zod';
import { booleanQuery } from '../../utils/validators.js';

export const TIPOS_MOVIMENTACAO = ['receita', 'despesa'];
const tipo = z.enum(TIPOS_MOVIMENTACAO, { message: 'Tipo deve ser receita ou despesa.' });

export const categoriaSchema = z.object({
  nome: z.string().trim().min(1, 'Informe o nome da categoria.').max(60),
  tipo,
  cor: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Cor inválida.').default('#64748b'),
});

export const atualizarCategoriaSchema = categoriaSchema.omit({ tipo: true });
export const statusCategoriaSchema = z.object({ ativa: z.boolean() });
export const listarCategoriasQuery = z.object({
  tipo: tipo.optional(),
  incluirInativas: booleanQuery.optional(),
});
