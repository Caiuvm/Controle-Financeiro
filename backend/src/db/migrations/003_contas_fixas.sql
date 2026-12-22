-- =====================================================================
-- Contas fixas (v2.0): despesas mensais com número definido de parcelas.
-- Cada parcela é uma movimentação comum, então saldos, orçamentos,
-- relatórios e alertas funcionam sem tratamento especial.
-- =====================================================================
CREATE TABLE contas_fixas (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id          uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  nome                varchar(100) NOT NULL,
  valor               numeric(14,2) NOT NULL CHECK (valor > 0),
  total_parcelas      integer NOT NULL CHECK (total_parcelas BETWEEN 1 AND 420),
  -- Pagas antes do cadastro: contam no progresso, mas não geram movimentação
  -- (já estão refletidas no saldo inicial da conta).
  parcelas_anteriores integer NOT NULL DEFAULT 0,
  -- Vencimento da primeira parcela gerada
  primeiro_vencimento date NOT NULL,
  categoria_id        uuid NOT NULL,
  conta_id            uuid NOT NULL,
  -- Coluna constante: permite a FK composta que exige categoria de despesa (RN09)
  tipo                varchar(10) NOT NULL DEFAULT 'despesa' CHECK (tipo = 'despesa'),
  encerrada_em        date,
  criado_em           timestamptz NOT NULL DEFAULT now(),
  atualizado_em       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT contas_fixas_anteriores_ck
    CHECK (parcelas_anteriores >= 0 AND parcelas_anteriores < total_parcelas),
  CONSTRAINT contas_fixas_categoria_fk FOREIGN KEY (categoria_id, tipo)
    REFERENCES categorias (id, tipo),
  CONSTRAINT contas_fixas_conta_fk FOREIGN KEY (conta_id, usuario_id)
    REFERENCES contas (id, usuario_id),
  CONSTRAINT contas_fixas_id_usuario_uk UNIQUE (id, usuario_id)
);
CREATE INDEX contas_fixas_usuario_idx ON contas_fixas (usuario_id);
CREATE TRIGGER trg_contas_fixas_atualizado BEFORE UPDATE ON contas_fixas
  FOR EACH ROW EXECUTE FUNCTION fn_set_atualizado_em();

ALTER TABLE movimentacoes
  ADD COLUMN conta_fixa_id  uuid,
  ADD COLUMN parcela_numero integer,
  ADD CONSTRAINT movimentacoes_conta_fixa_fk FOREIGN KEY (conta_fixa_id, usuario_id)
    REFERENCES contas_fixas (id, usuario_id),
  ADD CONSTRAINT movimentacoes_parcela_ck
    CHECK ((conta_fixa_id IS NULL) = (parcela_numero IS NULL)),
  ADD CONSTRAINT movimentacoes_parcela_uk UNIQUE (conta_fixa_id, parcela_numero);

-- Mesmo endurecimento da migration 002 para a tabela nova.
ALTER TABLE contas_fixas ENABLE ROW LEVEL SECURITY;
DO $$
DECLARE
  papel text;
BEGIN
  FOREACH papel IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = papel) THEN
      EXECUTE format('REVOKE ALL ON contas_fixas FROM %I', papel);
    END IF;
  END LOOP;
END
$$;
