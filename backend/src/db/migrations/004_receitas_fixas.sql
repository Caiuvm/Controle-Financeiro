-- =====================================================================
-- Contas fixas também para receitas (ex.: salário) e sem data para acabar
-- (total_parcelas NULL). As parcelas futuras das contas sem prazo são
-- criadas aos poucos: ver gerarParcelas em contas-fixas.service.js.
-- =====================================================================
ALTER TABLE contas_fixas
  DROP CONSTRAINT contas_fixas_tipo_check,
  ADD CONSTRAINT contas_fixas_tipo_check CHECK (tipo IN ('receita', 'despesa')),
  ALTER COLUMN tipo DROP DEFAULT,
  ALTER COLUMN total_parcelas DROP NOT NULL,
  -- Sem prazo não há progresso a contar, então não existem parcelas anteriores
  ADD CONSTRAINT contas_fixas_sem_prazo_ck CHECK (total_parcelas IS NOT NULL OR parcelas_anteriores = 0);
