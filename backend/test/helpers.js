import './setup-env.js';
import request from 'supertest';
import { initDb, db } from '../src/db/index.js';
import { runMigrations } from '../src/db/migrator.js';
import { createApp } from '../src/app.js';

/** Sobe a aplicação com um PostgreSQL em memória (PGlite) isolado por arquivo de teste. */
export async function setupApp() {
  await initDb({ databaseUrl: null, pgliteDir: 'memory://' });
  await runMigrations({ log: () => {} });
  return createApp();
}

export const teardown = () => db.close();

let seq = 0;
/** Cria um usuário e devolve um agente supertest com o cookie de sessão. */
export async function novoUsuario(app, overrides = {}) {
  seq += 1;
  const dados = { nome: `Usuário ${seq}`, email: `user${seq}_${Date.now()}@teste.com`, senha: 'senha1234', ...overrides };
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/cadastro').send(dados).expect(201);
  return { agent, user: res.body, dados };
}

export async function categoriaPorNome(agent, tipo, nome) {
  const res = await agent.get(`/api/categorias?tipo=${tipo}`).expect(200);
  return res.body.find((c) => c.nome === nome);
}

export { request, db };
