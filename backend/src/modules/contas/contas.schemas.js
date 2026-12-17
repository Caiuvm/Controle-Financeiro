import { z } from 'zod';
import { isoDate, optionalText, signedMoney, booleanQuery } from '../../utils/validators.js';

export const TIPOS_CONTA = ['dinheiro', 'corrente', 'poupanca', 'carteira_digital', 'investimento', 'outro'];

export const contaSchema = z.object({
  nome: z.string().trim().min(1, 'Informe o nome da conta.').max(80),
  tipo: z.enum(TIPOS_CONTA, { message: 'Tipo de conta inválido.' }),
  saldoInicial: signedMoney.default('0'),
  dataAbertura: isoDate,
  descricao: optionalText(255),
});

export const statusContaSchema = z.object({ ativa: z.boolean() });
export const listarContasQuery = z.object({ incluirInativas: booleanQuery.optional() });
