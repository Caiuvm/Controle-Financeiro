import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { setupApp, teardown, novoUsuario, request, db } from './helpers.js';
import { testOutbox } from '../src/utils/mailer.js';

let app;
before(async () => { app = await setupApp(); });
after(teardown);

describe('Autenticação (RF01)', () => {
  test('cadastra usuário, cria carteira padrão e não armazena senha em texto puro', async () => {
    const { agent, user, dados } = await novoUsuario(app);
    assert.equal(user.email, dados.email);
    assert.equal(user.senha_hash, undefined);

    const [row] = await db.query('SELECT senha_hash FROM usuarios WHERE id = $1', [user.id]);
    assert.notEqual(row.senha_hash, dados.senha);
    assert.match(row.senha_hash, /^\$2[aby]\$/);

    const contas = await agent.get('/api/contas').expect(200);
    assert.equal(contas.body.length, 1);
  });

  test('rejeita e-mail duplicado e senha fraca', async () => {
    const { dados } = await novoUsuario(app);
    await request(app).post('/api/auth/cadastro').send({ ...dados, email: dados.email.toUpperCase() }).expect(409);
    const res = await request(app).post('/api/auth/cadastro')
      .send({ nome: 'Fulano', email: 'fraca@teste.com', senha: '123' }).expect(400);
    assert.ok(res.body.erro);
  });

  test('login, sessão, logout', async () => {
    const { dados } = await novoUsuario(app);
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ email: dados.email, senha: 'errada123' }).expect(401);
    await agent.post('/api/auth/login').send({ email: dados.email, senha: dados.senha }).expect(200);
    await agent.get('/api/auth/me').expect(200);
    await agent.post('/api/auth/logout').expect(204);
    await agent.get('/api/auth/me').expect(401);
  });

  test('rotas protegidas exigem autenticação', async () => {
    await request(app).get('/api/movimentacoes').expect(401);
  });

  test('atualiza perfil e troca de senha invalida sessões antigas', async () => {
    const { agent, dados } = await novoUsuario(app);
    const outraSessao = request.agent(app);
    await outraSessao.post('/api/auth/login').send({ email: dados.email, senha: dados.senha }).expect(200);

    const perfil = await agent.put('/api/auth/perfil').send({ nome: 'Novo Nome', email: dados.email }).expect(200);
    assert.equal(perfil.body.nome, 'Novo Nome');

    await agent.put('/api/auth/senha').send({ senhaAtual: 'errada', novaSenha: 'nova12345' }).expect(400);
    await agent.put('/api/auth/senha').send({ senhaAtual: dados.senha, novaSenha: 'nova12345' }).expect(200);
    await agent.get('/api/auth/me').expect(200); // sessão atual renovada
    await outraSessao.get('/api/auth/me').expect(401); // sessão antiga invalidada
  });

  test('recuperação de senha com token de uso único (RF01.5)', async () => {
    const { dados } = await novoUsuario(app);
    await request(app).post('/api/auth/esqueci-senha').send({ email: 'naoexiste@teste.com' }).expect(200);
    await request(app).post('/api/auth/esqueci-senha').send({ email: dados.email }).expect(200);

    const mail = testOutbox.findLast((m) => m.to === dados.email);
    const token = mail.text.match(/token=([a-f0-9]+)/)[1];

    await request(app).post('/api/auth/redefinir-senha').send({ token, novaSenha: 'outra12345' }).expect(200);
    await request(app).post('/api/auth/redefinir-senha').send({ token, novaSenha: 'outra12345' }).expect(400);
    await request(app).post('/api/auth/login').send({ email: dados.email, senha: 'outra12345' }).expect(200);
  });
});

describe('Modo bearer (frontend em outro domínio)', () => {
  test('login com X-Auth-Mode: bearer devolve token e não grava cookie', async () => {
    const { dados } = await novoUsuario(app);
    const res = await request(app).post('/api/auth/login').set('X-Auth-Mode', 'bearer')
      .send({ email: dados.email, senha: dados.senha }).expect(200);
    assert.ok(res.body.token);
    assert.equal(res.headers['set-cookie'], undefined);
    await request(app).get('/api/auth/me').set('Authorization', `Bearer ${res.body.token}`).expect(200);
    await request(app).get('/api/auth/me').set('Authorization', 'Bearer invalido').expect(401);
  });
});
