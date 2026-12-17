-- =====================================================================
-- Endurecimento para hospedagem em provedores como o Supabase.
-- O Supabase expõe o schema "public" pela Data API (PostgREST) aos papéis
-- "anon" e "authenticated". Toda a lógica de acesso deste sistema fica na
-- API Node, então bloqueamos esse acesso direto:
--   1. RLS habilitado sem políticas => nenhum acesso para outros papéis.
--      (O dono das tabelas — usuário usado pela API — não é afetado.)
--   2. View com security_invoker, para não contornar o RLS.
--   3. Revoga privilégios de anon/authenticated quando esses papéis existem.
-- Em um PostgreSQL comum estes comandos são inofensivos.
-- =====================================================================

ALTER TABLE usuarios            ENABLE ROW LEVEL SECURITY;
ALTER TABLE redefinicoes_senha  ENABLE ROW LEVEL SECURITY;
ALTER TABLE contas              ENABLE ROW LEVEL SECURITY;
ALTER TABLE categorias          ENABLE ROW LEVEL SECURITY;
ALTER TABLE movimentacoes       ENABLE ROW LEVEL SECURITY;
ALTER TABLE transferencias      ENABLE ROW LEVEL SECURITY;
ALTER TABLE orcamentos          ENABLE ROW LEVEL SECURITY;
ALTER TABLE metas               ENABLE ROW LEVEL SECURITY;
ALTER TABLE notificacoes        ENABLE ROW LEVEL SECURITY;
ALTER TABLE auditoria           ENABLE ROW LEVEL SECURITY;
ALTER TABLE schema_migrations   ENABLE ROW LEVEL SECURITY;

ALTER VIEW vw_saldos_contas SET (security_invoker = true);

DO $$
DECLARE
  papel text;
BEGIN
  FOREACH papel IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = papel) THEN
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM %I', papel);
      EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM %I', papel);
      EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM %I', papel);
    END IF;
  END LOOP;
END
$$;
