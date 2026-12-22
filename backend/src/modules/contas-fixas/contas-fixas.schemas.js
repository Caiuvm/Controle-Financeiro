import { z } from 'zod';
import { today } from '../../utils/dates.js';
import { isoDate, positiveMoney, uuid } from '../../utils/validators.js';

export const MAX_PARCELAS = 420; // 35 anos

// Protege contra erro de digitação no ano, que geraria centenas de parcelas retroativas.
const MAX_ANOS_RETROATIVOS = 10;
const dataMinima = () => `${Number(today().slice(0, 4)) - MAX_ANOS_RETROATIVOS}-01-01`;

const nome = z.string().trim().min(1, 'Informe o nome da conta fixa.').max(100);

// null = sem data para acabar
const totalParcelas = z.coerce
  .number({ message: 'Informe a quantidade de meses.' })
  .int('A quantidade de meses deve ser um número inteiro.')
  .min(1, 'A quantidade de meses deve ser de pelo menos 1.')
  .max(MAX_PARCELAS, `A quantidade máxima é de ${MAX_PARCELAS} meses.`)
  .nullable();

export const atualizarContaFixaSchema = z.object({
  nome,
  valor: positiveMoney,
  totalParcelas,
  diaVencimento: z.coerce
    .number({ message: 'Informe o dia do mês.' })
    .int('O dia do mês deve ser um número inteiro.')
    .min(1, 'O dia do mês deve ser entre 1 e 31.')
    .max(31, 'O dia do mês deve ser entre 1 e 31.'),
  categoriaId: uuid,
  contaId: uuid,
});

export const contaFixaSchema = z
  .object({
    tipo: z.enum(['receita', 'despesa'], { message: 'Tipo deve ser receita ou despesa.' }).default('despesa'),
    nome,
    valor: positiveMoney,
    totalParcelas,
    parcelasAnteriores: z.coerce
      .number({ message: 'Informe quantas parcelas já foram pagas.' })
      .int('As parcelas já pagas devem ser um número inteiro.')
      .min(0, 'As parcelas já pagas não podem ser negativas.')
      .default(0),
    primeiroVencimento: isoDate.refine((d) => d >= dataMinima(), 'A data está muito no passado. Confira o ano.'),
    categoriaId: uuid,
    contaId: uuid,
  })
  .refine((c) => c.totalParcelas !== null || c.parcelasAnteriores === 0, {
    message: 'Parcelas já pagas só se aplicam a contas com quantidade de meses definida.',
    path: ['parcelasAnteriores'],
  })
  .refine((c) => c.totalParcelas === null || c.parcelasAnteriores < c.totalParcelas, {
    message: 'As parcelas já pagas devem ser menos que o total.',
    path: ['parcelasAnteriores'],
  });
