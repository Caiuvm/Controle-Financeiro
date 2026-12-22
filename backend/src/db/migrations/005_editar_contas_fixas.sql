-- =====================================================================
-- Edição de contas fixas: as mudanças valem só dos lançamentos pendentes
-- de hoje em diante, então o que descreve o passado fica guardado à parte.
-- =====================================================================
ALTER TABLE contas_fixas
  -- Dia desejado; nos meses curtos vence no último dia. Não dá para deduzi-lo de
  -- primeiro_vencimento depois de editado (ex.: dia 31 em conta iniciada em fevereiro).
  ADD COLUMN dia_vencimento integer CHECK (dia_vencimento BETWEEN 1 AND 31),
  -- Valor das parcelas pagas antes do cadastro; não muda com reajustes.
  ADD COLUMN valor_inicial numeric(14,2) CHECK (valor_inicial > 0);

UPDATE contas_fixas
   SET dia_vencimento = EXTRACT(DAY FROM primeiro_vencimento)::int, valor_inicial = valor;

ALTER TABLE contas_fixas
  ALTER COLUMN dia_vencimento SET NOT NULL,
  ALTER COLUMN valor_inicial SET NOT NULL;
