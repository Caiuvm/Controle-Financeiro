# Sistema de Controle Financeiro Pessoal

Aplicação web full stack para registrar, organizar e analisar finanças pessoais.
**React 19 + Vite** no frontend, **Node.js + Express 5** na API REST e **PostgreSQL** no banco.

## Como executar

Pré-requisito: Node.js 22.9+ (testado com Node 24).

> Para publicar na internet (Supabase + GitHub), veja **[Deploy em produção](#deploy-em-produção-supabase--render--github-pages)**.

```powershell
npm run install:all
```

### Opção A — PostgreSQL instalado (recomendado)

1. Crie o banco: `createdb financeiro` (ou pelo pgAdmin).
2. Copie `backend/.env.example` para `backend/.env` e preencha `DATABASE_URL`
   (ex.: `postgres://postgres:SUA_SENHA@localhost:5432/financeiro`) e `JWT_SECRET`.

### Opção B — sem configurar nada

Se `DATABASE_URL` estiver vazio, a API usa um **PostgreSQL embutido (PGlite)**, persistido em
`backend/.pgdata`. Ideal para desenvolvimento rápido; para produção use a opção A.

### Subir a aplicação

```powershell
npm run dev
```

- Frontend: http://localhost:5173
- API: http://localhost:3333/api

As migrations rodam automaticamente na inicialização da API (ou manualmente com `npm run migrate`).

### Outros comandos

| Comando | Descrição |
|---|---|
| `npm test` | Testes automatizados da API (banco em memória, não precisa de PostgreSQL) |
| `npm run build` | Build de produção do frontend (`frontend/dist`) |
| `npm run migrate` | Aplica migrations pendentes |

## Arquitetura

```
backend/
  src/
    config/        variáveis de ambiente
    db/            adaptador do banco (pg | PGlite), migrator e migrations SQL
    middlewares/   autenticação, validação (Zod), tratamento de erros
    modules/       um módulo por domínio: *.routes.js → *.service.js (+ *.schemas.js)
      auth  contas  contas-fixas  categorias  movimentacoes  transferencias
      orcamentos  metas  relatorios  notificacoes
    utils/         validadores, datas, auditoria, e-mail
  test/            testes de integração (node:test + supertest)
frontend/
  src/
    api/           cliente HTTP
    components/    UI reutilizável, gráficos SVG, layout, modal
    contexts/      autenticação, toasts
    hooks/         mutações, formulários, listas compartilhadas
    pages/         uma tela por rota (carregadas sob demanda)
    styles/        CSS global mobile-first (tema claro/escuro, impressão)
```

**Fluxo:** a rota valida a entrada com Zod → o service aplica as regras de negócio e acessa o banco
com SQL parametrizado → a resposta volta em JSON. No frontend, o React Query mantém o cache e,
após qualquer alteração, invalida os dados dependentes (saldos, relatórios, orçamentos, alertas).

## Decisões técnicas

- **Precisão financeira (RNF11):** valores em `NUMERIC(14,2)` e trafegados como *string* na API —
  nunca passam por `float` nos cálculos.
- **Saldos calculados, não armazenados (RN05, RN12):** a view `vw_saldos_contas` soma saldo inicial,
  movimentações efetivadas e transferências. Excluir ou editar um lançamento reflete imediatamente,
  sem risco de saldo dessincronizado.
- **Integridade no banco (RNF06):** `CHECK (valor > 0)`, FK composta `(categoria_id, tipo)` que impede
  categoria de tipo errado (RN09), FK `(conta_id, usuario_id)` que impede usar conta de outro usuário,
  `status = efetivada ⇔ data_efetivacao preenchida`, transferência com contas distintas.
- **Transações (RN11):** criação/edição/exclusão de movimentações e transferências rodam em transação,
  junto com o registro de **auditoria** (RNF12: estado anterior e novo em JSONB).
- **Segurança:** senhas com bcrypt (RNF03); sessão JWT em cookie `httpOnly` + `SameSite=Lax` (ou token Bearer quando o frontend está em outro domínio);
  troca/redefinição de senha invalida sessões antigas; rate limit nas rotas de autenticação;
  Helmet; toda consulta filtra por `usuario_id` (RN10); token de recuperação de uso único,
  armazenado como hash e com expiração de 1 h; resposta idêntica para e-mail existente ou não.
- **Desempenho:** índices nas consultas principais, paginação com contagem via *window function*,
  dashboard em uma única requisição, code-splitting por rota, gráficos em SVG puro (sem biblioteca de
  gráficos), bundle da aplicação ≈ 7 KB gzip + vendor ≈ 97 KB gzip.
- **Responsividade e acessibilidade:** layout mobile-first; tabelas viram cartões no celular; modais
  com `<dialog>` nativo (foco e Esc); rótulos associados; tema escuro automático.

## Regras de negócio implementadas

| Regra | Onde |
|---|---|
| Receita/despesa só afeta saldo quando efetivada (RN01–RN04) | `vw_saldos_contas` |
| Saldo total = contas ativas (RN06) | `relatorios.service.saldoTotal` |
| Transferência não altera patrimônio nem relatórios (RN07, RF07.4) | tabela separada `transferencias` |
| Valor > 0 (RN08) | Zod + `CHECK` |
| Categoria compatível com o tipo (RN09) | service + FK composta |
| Isolamento por usuário (RN10) | `requireAuth` + `WHERE usuario_id` + FKs compostas |
| Conta/categoria com histórico: desativar em vez de excluir (RF05.4, RF06.5) | services |
| Alertas de vencimento (5 dias), vencidas, orçamento ≥ 80 %/100 %, metas (RF11) | `notificacoes.service` |

Convenções: relatórios usam a **data de competência** (recebimento/vencimento); o valor “utilizado”
de um orçamento inclui despesas pagas e pendentes do mês (compromissos assumidos).

## Exportação (RF10.7)

- **CSV:** botão na tela de Relatórios (separador `;`, decimal com vírgula, compatível com Excel).
- **PDF:** botão “PDF” abre a impressão do navegador com layout próprio para impressão → “Salvar como PDF”.

## API (resumo)

Todas as rotas abaixo de `/api` (exceto `/auth/*` públicas) exigem sessão.

| Recurso | Endpoints |
|---|---|
| Auth | `POST /auth/cadastro`, `/auth/login`, `/auth/logout`, `/auth/esqueci-senha`, `/auth/redefinir-senha` · `GET /auth/me` · `PUT /auth/perfil`, `/auth/senha` |
| Contas | `GET/POST /contas` · `GET/PUT/DELETE /contas/:id` · `PATCH /contas/:id/status` |
| Categorias | `GET/POST /categorias` · `PUT/DELETE /categorias/:id` · `PATCH /categorias/:id/status` |
| Movimentações | `GET/POST /movimentacoes` (filtros: tipo, status, categoriaId, contaId, inicio, fim, busca, pagina) · `GET/PUT/DELETE /movimentacoes/:id` · `PATCH /movimentacoes/:id/status` |
| Contas fixas | `GET/POST /contas-fixas` · `GET/PUT/DELETE /contas-fixas/:id` · `POST /contas-fixas/:id/encerrar` (pagar uma parcela: `PATCH /movimentacoes/:id/status`) |
| Transferências | `GET/POST /transferencias` · `DELETE /transferencias/:id` |
| Orçamentos | `GET /orcamentos?mes=AAAA-MM` · `POST /orcamentos`, `/orcamentos/copiar` · `PUT/DELETE /orcamentos/:id` |
| Metas | `GET/POST /metas` · `PUT/DELETE /metas/:id` · `POST /metas/:id/aportes` |
| Relatórios | `GET /relatorios/dashboard`, `/resumo`, `/categorias`, `/mensal`, `/evolucao-saldo`, `/exportar.csv` |
| Notificações | `GET /notificacoes` · `PATCH /notificacoes/:id/lida`, `/notificacoes/lidas` |

## Recuperação de senha

Nesta versão o e-mail de recuperação é **exibido no console da API** (link com o token).
Para produção, troque a implementação de `backend/src/utils/mailer.js` por um provedor SMTP/API.

---

## Deploy em produção (Supabase + Render + GitHub Pages)

### Visão geral

O GitHub Pages hospeda **somente arquivos estáticos** (HTML, CSS e JS) e não executa Node.js.
Por isso, cada parte do sistema vai para um serviço, todos com plano gratuito:

| Parte | Onde fica | Por quê |
|---|---|---|
| Código-fonte | **GitHub** (repositório) | versionamento; os outros serviços publicam a partir dele |
| Frontend (React) | **GitHub Pages** | site estático publicado por um GitHub Actions a cada `push` |
| API (Node.js) | **Render** | executa o servidor Node e se conecta ao banco |
| Banco (PostgreSQL) | **Supabase** | PostgreSQL gerenciado, com backups |

```
Navegador ──► usuario.github.io/repositorio   (GitHub Pages: React)
    │
    └──── fetch + token ──► sua-api.onrender.com/api   (Render: Node.js)
                                   │
                                   └── SSL ──► Supabase (PostgreSQL)
```

O que já está pronto no projeto para isso:

- `.github/workflows/deploy-frontend.yml`: build e publicação do frontend no GitHub Pages.
- `.github/workflows/ci.yml`: roda os testes da API e o build do frontend a cada `push` ou PR.
- `render.yaml`: configuração (Blueprint) da API no Render.
- `backend/src/db/migrations/002_seguranca_supabase.sql`: bloqueia o acesso direto às tabelas pela
  Data API do Supabase. Toda leitura e escrita passa pela API, que verifica o usuário.
- Modo **token Bearer** no frontend: como o site (`github.io`) e a API (`onrender.com`) ficam em
  domínios diferentes, os navegadores bloqueiam o cookie de sessão. Quando `VITE_API_URL` está
  definido, o frontend guarda o token e o envia no cabeçalho `Authorization`.

> As migrations rodam sozinhas quando a API inicia. Você não precisa criar tabelas no Supabase.

---

### Passo 1 — Enviar o código para o GitHub

1. Crie uma conta em <https://github.com> (se ainda não tiver).
2. Clique em **New repository**. Escolha um nome (ex.: `controle-financeiro`), deixe **Public**
   (o GitHub Pages gratuito exige repositório público) e **não** marque "Add a README".
3. Na pasta do projeto, rode no PowerShell (troque `SEU-USUARIO`):

```powershell
git init
```

```powershell
git add .
```

```powershell
git commit -m "Primeira versão do controle financeiro"
```

```powershell
git branch -M main
```

```powershell
git remote add origin https://github.com/SEU-USUARIO/controle-financeiro.git
```

```powershell
git push -u origin main
```

> O `.gitignore` já impede o envio de `node_modules`, `.env` e `.pgdata`. **Nunca** envie o
> arquivo `.env`: ele contém senhas. Confira com `git status` antes do primeiro commit.

---

### Passo 2 — Criar o banco no Supabase

1. Crie uma conta em <https://supabase.com> e clique em **New project**.
2. Preencha:
   - **Name:** `controle-financeiro`
   - **Database Password:** clique em *Generate a password* e **guarde essa senha**
     (ela será usada na string de conexão).
   - **Region:** `South America (São Paulo)`, a mais próxima do Brasil.
3. Aguarde o projeto ficar pronto (1 a 2 minutos).
4. No topo da página do projeto, clique em **Connect**. Na aba **Connection String**, escolha
   **Session pooler** e copie a URL. Ela tem este formato:

   ```
   postgresql://postgres.abcdefghijkl:[YOUR-PASSWORD]@aws-0-sa-east-1.pooler.supabase.com:5432/postgres
   ```

   Substitua `[YOUR-PASSWORD]` pela senha do passo 2.

   - Use o **Session pooler**, e não o *Direct connection*: a conexão direta só funciona por
     IPv6, que o Render não suporta.
   - Se a senha tiver caracteres especiais (`@ # / ? %`), codifique-os na URL
     (`@` → `%40`, `#` → `%23`, `/` → `%2F`, `?` → `%3F`, `%` → `%25`).
   - Não acrescente `?sslmode=...`: o SSL é configurado pela variável `DATABASE_SSL`.
5. *(Recomendado)* Como este sistema não usa a API REST automática do Supabase, desligue-a:
   **Project Settings → Data API → Enable Data API = off**. A migration 002 já bloqueia esse
   acesso; desligar é uma camada extra de proteção.

---

### Passo 3 — Publicar a API no Render

1. Crie uma conta em <https://render.com> usando **Sign in with GitHub**.
2. Clique em **New → Blueprint** e selecione o repositório `controle-financeiro`.
   O Render lê o arquivo `render.yaml` e mostra o serviço `controle-financeiro-api`.
3. Ele vai pedir os valores das variáveis marcadas como secretas:

   | Variável | Valor |
   |---|---|
   | `DATABASE_URL` | a URL do Supabase do passo 2 (com a senha) |
   | `CORS_ORIGIN` | `https://SEU-USUARIO.github.io` (sem barra e sem o nome do repositório) |
   | `APP_URL` | `https://SEU-USUARIO.github.io/controle-financeiro` (usado no e-mail de recuperação de senha) |

   `JWT_SECRET` é gerado automaticamente pelo Render, e `NODE_ENV`, `DATABASE_SSL` e `NODE_VERSION`
   já vêm preenchidos.
4. Clique em **Apply** e aguarde o deploy. No log deve aparecer:

   ```
   ✔ migration aplicada: 001_inicial.sql
   ✔ migration aplicada: 002_seguranca_supabase.sql
   🚀 API ouvindo em ...
   ```

5. Copie a URL do serviço (ex.: `https://controle-financeiro-api.onrender.com`) e teste no navegador:
   `https://controle-financeiro-api.onrender.com/api/health` deve responder `{"status":"ok"}`.
6. No Supabase, em **Table Editor**, as tabelas (`usuarios`, `contas`, `movimentacoes`...) e as
   categorias padrão já devem aparecer.

> **Plano gratuito do Render:** o serviço "dorme" após 15 minutos sem uso. O primeiro acesso depois
> disso leva até cerca de 1 minuto. Para evitar, use um plano pago ou um monitor que acesse `/api/health`.
>
> **Sem Blueprint (manual):** *New → Web Service*, escolha o repositório e configure
> **Root Directory** = `backend`, **Build Command** = `npm ci --omit=dev`, **Start Command** = `npm start`,
> **Health Check Path** = `/api/health`. Depois cadastre as variáveis da tabela acima, mais
> `NODE_ENV=production`, `NODE_VERSION=24`, `DATABASE_SSL=true` e um `JWT_SECRET` forte:
>
> ```powershell
> node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
> ```

---

### Passo 4 — Publicar o frontend no GitHub Pages

1. No repositório do GitHub, abra **Settings → Pages** e, em **Build and deployment → Source**,
   escolha **GitHub Actions**.
2. Abra **Settings → Secrets and variables → Actions → aba Variables → New repository variable**:
   - **Name:** `VITE_API_URL`
   - **Value:** `https://controle-financeiro-api.onrender.com/api` (a URL do Render **+ `/api`**)
3. Abra a aba **Actions**, selecione **Deploy do frontend (GitHub Pages)** e clique em
   **Run workflow**. Nas próximas vezes ele roda sozinho a cada `push` que altere o `frontend/`.
4. Ao terminar, o site fica em `https://SEU-USUARIO.github.io/controle-financeiro/`.

O workflow ajusta sozinho o caminho base (`/nome-do-repositorio/`). Se o repositório se chamar
`SEU-USUARIO.github.io`, o site é publicado na raiz. Ele também gera um `404.html` para que
recarregar a página em rotas como `/despesas` consiga funcionar.

---

### Passo 5 — Testar em produção

1. Acesse o site, crie uma conta e faça login.
2. Cadastre uma conta financeira, uma receita e uma despesa e confira o dashboard.
3. Recarregue a página em `/despesas` (deve continuar logado e na mesma tela).
4. Exporte o CSV em **Relatórios**.
5. Teste no celular.

---

### Atualizações do sistema

Depois da configuração inicial, basta enviar as alterações:

```powershell
git add .
```

```powershell
git commit -m "Descrição da alteração"
```

```powershell
git push
```

- O **CI** roda os testes da API e o build do frontend.
- O **Render** publica a nova API depois que o CI passar (`autoDeployTrigger: checksPass`).
- O **GitHub Pages** publica o novo frontend se algo em `frontend/` mudou.
- Novas migrations (`backend/src/db/migrations/003_...sql`) são aplicadas quando a API reinicia.

---

### Problemas comuns

| Sintoma | Causa provável e solução |
|---|---|
| Log do Render: `ENETUNREACH`, `ENOTFOUND` ou timeout ao conectar | Você usou a *Direct connection*. Use a URL do **Session pooler** (passo 2.4). |
| Log do Render: `password authentication failed` | Senha errada na `DATABASE_URL` ou caracteres especiais não codificados. |
| Log do Render: `self-signed certificate in certificate chain` | Confira se `DATABASE_SSL=true` e se a URL **não** tem `?sslmode=`. |
| Log do Render: `DATABASE_URL deve ser definido em produção` | A variável não foi preenchida no Render. |
| Site abre, mas o login dá "Failed to fetch" ou erro de CORS no console (F12) | `CORS_ORIGIN` no Render deve ser exatamente `https://SEU-USUARIO.github.io`. Confira também se `VITE_API_URL` termina em `/api` e rode o workflow de novo. |
| Página em branco no GitHub Pages | O site foi aberto sem o nome do repositório na URL, ou o Pages não está com *Source = GitHub Actions*. |
| Primeira requisição demora cerca de 1 minuto | Normal no plano gratuito do Render (a API estava dormindo). |
| Projeto do Supabase pausado | No plano gratuito, projetos sem uso por 7 dias são pausados. Reative no painel do Supabase. |

### Segurança em produção

- O `JWT_SECRET` é gerado pelo Render; nunca o coloque no código.
- A senha do banco fica apenas na variável `DATABASE_URL` do Render.
- No modo GitHub Pages o token de sessão fica no `localStorage` do navegador, o padrão para
  frontend e API em domínios diferentes. Se no futuro usar **domínio próprio** (ex.: `app.seusite.com`
  para o site e `api.seusite.com` para a API), deixe `VITE_API_URL` vazio e sirva o frontend e a API
  no mesmo site para voltar ao cookie `httpOnly`, que é mais protegido.
- Para validar o certificado do Supabase em vez de apenas cifrar a conexão, baixe-o em
  **Project Settings → Database → SSL Configuration** e cadastre o conteúdo do arquivo na variável
  `DATABASE_CA_CERT` do Render.
- E-mails de recuperação de senha ainda aparecem só no log da API (*Logs* no Render). Para enviar
  e-mails de verdade, integre um provedor em `backend/src/utils/mailer.js`.
