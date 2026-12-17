-- =====================================================================
-- Sistema de Controle Financeiro Pessoal — modelagem inicial
-- Valores monetários: NUMERIC(14,2) (RNF11)
-- Saldos de contas são CALCULADOS (view vw_saldos_contas), nunca
-- armazenados, garantindo consistência após exclusões/edições (RN05, RN12).
-- =====================================================================

CREATE OR REPLACE FUNCTION fn_set_atualizado_em() RETURNS trigger AS $$
BEGIN
  NEW.atualizado_em = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ---------------------------------------------------------------------
-- Usuários
-- ---------------------------------------------------------------------
CREATE TABLE usuarios (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome           varchar(120) NOT NULL,
  email          varchar(254) NOT NULL,
  senha_hash     text NOT NULL,
  versao_token   integer NOT NULL DEFAULT 0,
  criado_em      timestamptz NOT NULL DEFAULT now(),
  atualizado_em  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX usuarios_email_uk ON usuarios (lower(email));
CREATE TRIGGER trg_usuarios_atualizado BEFORE UPDATE ON usuarios
  FOR EACH ROW EXECUTE FUNCTION fn_set_atualizado_em();

CREATE TABLE redefinicoes_senha (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id  uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  token_hash  char(64) NOT NULL UNIQUE,
  expira_em   timestamptz NOT NULL,
  usado_em    timestamptz,
  criado_em   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX redefinicoes_usuario_idx ON redefinicoes_senha (usuario_id);

-- ---------------------------------------------------------------------
-- Contas financeiras
-- ---------------------------------------------------------------------
CREATE TABLE contas (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id     uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  nome           varchar(80) NOT NULL,
  tipo           varchar(20) NOT NULL
                 CHECK (tipo IN ('dinheiro','corrente','poupanca','carteira_digital','investimento','outro')),
  saldo_inicial  numeric(14,2) NOT NULL DEFAULT 0,
  data_abertura  date NOT NULL DEFAULT current_date,
  descricao      varchar(255),
  ativa          boolean NOT NULL DEFAULT true,
  criado_em      timestamptz NOT NULL DEFAULT now(),
  atualizado_em  timestamptz NOT NULL DEFAULT now(),
  -- Permite FKs compostas que garantem que a conta pertence ao mesmo usuário
  CONSTRAINT contas_id_usuario_uk UNIQUE (id, usuario_id)
);
CREATE INDEX contas_usuario_idx ON contas (usuario_id);
CREATE TRIGGER trg_contas_atualizado BEFORE UPDATE ON contas
  FOR EACH ROW EXECUTE FUNCTION fn_set_atualizado_em();

-- ---------------------------------------------------------------------
-- Categorias (usuario_id NULL = categoria predefinida do sistema)
-- ---------------------------------------------------------------------
CREATE TABLE categorias (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id     uuid REFERENCES usuarios(id) ON DELETE CASCADE,
  nome           varchar(60) NOT NULL,
  tipo           varchar(10) NOT NULL CHECK (tipo IN ('receita','despesa')),
  cor            char(7) NOT NULL DEFAULT '#64748b' CHECK (cor ~ '^#[0-9a-fA-F]{6}$'),
  ativa          boolean NOT NULL DEFAULT true,
  criado_em      timestamptz NOT NULL DEFAULT now(),
  atualizado_em  timestamptz NOT NULL DEFAULT now(),
  -- Permite FK composta (categoria_id, tipo): garante compatibilidade de tipo (RN09)
  CONSTRAINT categorias_id_tipo_uk UNIQUE (id, tipo)
);
CREATE UNIQUE INDEX categorias_nome_uk
  ON categorias (COALESCE(usuario_id, '00000000-0000-0000-0000-000000000000'::uuid), tipo, lower(nome));
CREATE TRIGGER trg_categorias_atualizado BEFORE UPDATE ON categorias
  FOR EACH ROW EXECUTE FUNCTION fn_set_atualizado_em();

-- ---------------------------------------------------------------------
-- Movimentações (receitas e despesas)
--   data            -> data de recebimento (receita) / vencimento (despesa)
--   data_efetivacao -> data em que foi efetivamente recebida/paga
-- ---------------------------------------------------------------------
CREATE TABLE movimentacoes (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id       uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  tipo             varchar(10) NOT NULL CHECK (tipo IN ('receita','despesa')),
  descricao        varchar(120) NOT NULL,
  valor            numeric(14,2) NOT NULL CHECK (valor > 0),            -- RN08
  categoria_id     uuid NOT NULL,
  conta_id         uuid NOT NULL,
  data             date NOT NULL,
  data_efetivacao  date,
  status           varchar(10) NOT NULL CHECK (status IN ('pendente','efetivada')),
  observacoes      varchar(500),
  criado_em        timestamptz NOT NULL DEFAULT now(),
  atualizado_em    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT movimentacoes_categoria_fk FOREIGN KEY (categoria_id, tipo)
    REFERENCES categorias (id, tipo),
  CONSTRAINT movimentacoes_conta_fk FOREIGN KEY (conta_id, usuario_id)
    REFERENCES contas (id, usuario_id),
  CONSTRAINT movimentacoes_efetivacao_ck
    CHECK ((status = 'efetivada') = (data_efetivacao IS NOT NULL))
);
CREATE INDEX movimentacoes_usuario_data_idx ON movimentacoes (usuario_id, data DESC);
CREATE INDEX movimentacoes_conta_efetivada_idx ON movimentacoes (conta_id) WHERE status = 'efetivada';
CREATE INDEX movimentacoes_categoria_idx ON movimentacoes (categoria_id);
CREATE INDEX movimentacoes_pendentes_idx ON movimentacoes (usuario_id, data) WHERE status = 'pendente';
CREATE TRIGGER trg_movimentacoes_atualizado BEFORE UPDATE ON movimentacoes
  FOR EACH ROW EXECUTE FUNCTION fn_set_atualizado_em();

-- ---------------------------------------------------------------------
-- Transferências entre contas (não são receitas/despesas — RF07.4)
-- ---------------------------------------------------------------------
CREATE TABLE transferencias (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id        uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  conta_origem_id   uuid NOT NULL,
  conta_destino_id  uuid NOT NULL,
  valor             numeric(14,2) NOT NULL CHECK (valor > 0),
  data              date NOT NULL,
  descricao         varchar(120),
  criado_em         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT transferencias_origem_fk FOREIGN KEY (conta_origem_id, usuario_id)
    REFERENCES contas (id, usuario_id),
  CONSTRAINT transferencias_destino_fk FOREIGN KEY (conta_destino_id, usuario_id)
    REFERENCES contas (id, usuario_id),
  CONSTRAINT transferencias_contas_distintas_ck CHECK (conta_origem_id <> conta_destino_id)
);
CREATE INDEX transferencias_usuario_data_idx ON transferencias (usuario_id, data DESC);
CREATE INDEX transferencias_origem_idx ON transferencias (conta_origem_id);
CREATE INDEX transferencias_destino_idx ON transferencias (conta_destino_id);

-- ---------------------------------------------------------------------
-- Orçamentos mensais por categoria de despesa
-- ---------------------------------------------------------------------
CREATE TABLE orcamentos (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id     uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  categoria_id   uuid NOT NULL,
  tipo           varchar(10) NOT NULL DEFAULT 'despesa' CHECK (tipo = 'despesa'),
  mes            date NOT NULL CHECK (EXTRACT(DAY FROM mes) = 1),
  valor_limite   numeric(14,2) NOT NULL CHECK (valor_limite > 0),
  criado_em      timestamptz NOT NULL DEFAULT now(),
  atualizado_em  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT orcamentos_categoria_fk FOREIGN KEY (categoria_id, tipo)
    REFERENCES categorias (id, tipo) ON DELETE CASCADE,
  CONSTRAINT orcamentos_unico_uk UNIQUE (usuario_id, categoria_id, mes)
);
CREATE TRIGGER trg_orcamentos_atualizado BEFORE UPDATE ON orcamentos
  FOR EACH ROW EXECUTE FUNCTION fn_set_atualizado_em();

-- ---------------------------------------------------------------------
-- Metas financeiras
-- ---------------------------------------------------------------------
CREATE TABLE metas (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id       uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  nome             varchar(80) NOT NULL,
  valor_alvo       numeric(14,2) NOT NULL CHECK (valor_alvo > 0),
  valor_acumulado  numeric(14,2) NOT NULL DEFAULT 0 CHECK (valor_acumulado >= 0),
  data_prevista    date,
  descricao        varchar(255),
  criado_em        timestamptz NOT NULL DEFAULT now(),
  atualizado_em    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX metas_usuario_idx ON metas (usuario_id);
CREATE TRIGGER trg_metas_atualizado BEFORE UPDATE ON metas
  FOR EACH ROW EXECUTE FUNCTION fn_set_atualizado_em();

-- ---------------------------------------------------------------------
-- Notificações (sincronizadas a partir do estado financeiro atual)
-- ---------------------------------------------------------------------
CREATE TABLE notificacoes (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id  uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  chave       varchar(120) NOT NULL,
  tipo        varchar(30) NOT NULL,
  nivel       varchar(10) NOT NULL CHECK (nivel IN ('info','aviso','critico')),
  titulo      varchar(120) NOT NULL,
  mensagem    varchar(255) NOT NULL,
  link        varchar(120),
  lida        boolean NOT NULL DEFAULT false,
  criado_em   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT notificacoes_chave_uk UNIQUE (usuario_id, chave)
);

-- ---------------------------------------------------------------------
-- Auditoria (RNF12)
-- ---------------------------------------------------------------------
CREATE TABLE auditoria (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  usuario_id        uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  entidade          varchar(30) NOT NULL,
  entidade_id       uuid NOT NULL,
  acao              varchar(10) NOT NULL CHECK (acao IN ('criar','alterar','excluir')),
  dados_anteriores  jsonb,
  dados_novos       jsonb,
  criado_em         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX auditoria_entidade_idx ON auditoria (usuario_id, entidade, entidade_id);

-- ---------------------------------------------------------------------
-- Saldo efetivo de cada conta (RN01–RN05, RN07)
-- ---------------------------------------------------------------------
CREATE VIEW vw_saldos_contas AS
SELECT
  c.id AS conta_id,
  c.usuario_id,
  c.saldo_inicial
    + COALESCE((SELECT SUM(CASE WHEN m.tipo = 'receita' THEN m.valor ELSE -m.valor END)
                  FROM movimentacoes m
                 WHERE m.conta_id = c.id AND m.status = 'efetivada'), 0)
    + COALESCE((SELECT SUM(t.valor) FROM transferencias t WHERE t.conta_destino_id = c.id), 0)
    - COALESCE((SELECT SUM(t.valor) FROM transferencias t WHERE t.conta_origem_id = c.id), 0)
    AS saldo
FROM contas c;

-- ---------------------------------------------------------------------
-- Categorias predefinidas (RF05.1)
-- ---------------------------------------------------------------------
INSERT INTO categorias (usuario_id, nome, tipo, cor) VALUES
  (NULL, 'Salário',       'receita', '#16a34a'),
  (NULL, 'Freelance',     'receita', '#0d9488'),
  (NULL, 'Investimentos', 'receita', '#2563eb'),
  (NULL, 'Outros',        'receita', '#64748b'),
  (NULL, 'Alimentação',   'despesa', '#ea580c'),
  (NULL, 'Moradia',       'despesa', '#9333ea'),
  (NULL, 'Transporte',    'despesa', '#0891b2'),
  (NULL, 'Educação',      'despesa', '#4f46e5'),
  (NULL, 'Saúde',         'despesa', '#dc2626'),
  (NULL, 'Lazer',         'despesa', '#db2777'),
  (NULL, 'Assinaturas',   'despesa', '#ca8a04'),
  (NULL, 'Outros',        'despesa', '#64748b');
