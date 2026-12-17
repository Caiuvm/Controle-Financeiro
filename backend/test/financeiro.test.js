import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { setupApp, teardown, novoUsuario, categoriaPorNome, db } from './helpers.js';
import { today } from '../src/utils/dates.js';

let app;
before(async () => { app = await setupApp(); });
after(teardown);

const hoje = today();
const mes = hoje.slice(0, 7);
const addDias = (iso, n) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

async function contexto() {
  const { agent, user } = await novoUsuario(app);
  const conta = (await agent.post('/api/contas').send({
    nome: 'Corrente', tipo: 'corrente', saldoInicial: '1000.00', dataAbertura: '2024-01-01',
  }).expect(201)).body;
  const salario = await categoriaPorNome(agent, 'receita', 'Salário');
  const alimentacao = await categoriaPorNome(agent, 'despesa', 'Alimentação');
  return { agent, user, conta, salario, alimentacao };
}

const saldoConta = async (agent, id) => (await agent.get(`/api/contas/${id}`).expect(200)).body.saldo;

describe('Movimentações e saldo (RF03, RF04, RN01–RN05, RN08, RN09, RN12)', () => {
  test('somente movimentações efetivadas alteram o saldo, com precisão decimal', async () => {
    const { agent, conta, salario, alimentacao } = await contexto();

    await agent.post('/api/movimentacoes').send({
      tipo: 'receita', descricao: 'Salário', valor: '0.10', categoriaId: salario.id,
      contaId: conta.id, data: hoje, status: 'efetivada',
    }).expect(201);
    await agent.post('/api/movimentacoes').send({
      tipo: 'receita', descricao: 'Bônus', valor: '0.20', categoriaId: salario.id,
      contaId: conta.id, data: hoje, status: 'efetivada',
    }).expect(201);
    assert.equal(await saldoConta(agent, conta.id), '1000.30'); // 0.1 + 0.2 sem erro de ponto flutuante

    const pendente = (await agent.post('/api/movimentacoes').send({
      tipo: 'despesa', descricao: 'Mercado', valor: '250,50', categoriaId: alimentacao.id,
      contaId: conta.id, data: hoje, status: 'pendente',
    }).expect(201)).body;
    assert.equal(await saldoConta(agent, conta.id), '1000.30'); // RN03

    await agent.patch(`/api/movimentacoes/${pendente.id}/status`).send({ status: 'efetivada' }).expect(200);
    assert.equal(await saldoConta(agent, conta.id), '749.80'); // RN02

    await agent.delete(`/api/movimentacoes/${pendente.id}`).expect(204);
    assert.equal(await saldoConta(agent, conta.id), '1000.30'); // RN12

    const auditoria = await db.query('SELECT acao FROM auditoria WHERE entidade_id = $1 ORDER BY id', [pendente.id]);
    assert.deepEqual(auditoria.map((a) => a.acao), ['criar', 'alterar', 'excluir']); // RNF12
  });

  test('valida valor positivo e compatibilidade de categoria', async () => {
    const { agent, conta, salario, alimentacao } = await contexto();
    const base = { descricao: 'X', categoriaId: alimentacao.id, contaId: conta.id, data: hoje, status: 'pendente', tipo: 'despesa' };
    await agent.post('/api/movimentacoes').send({ ...base, valor: '0' }).expect(400);
    await agent.post('/api/movimentacoes').send({ ...base, valor: '-5' }).expect(400);
    await agent.post('/api/movimentacoes').send({ ...base, valor: '1.999' }).expect(400);
    const res = await agent.post('/api/movimentacoes').send({ ...base, valor: '10', categoriaId: salario.id }).expect(400);
    assert.match(res.body.erro, /não é de despesa/);
  });

  test('filtra por tipo, status, categoria, período e destaca vencidas', async () => {
    const { agent, conta, salario, alimentacao } = await contexto();
    const mk = (o) => agent.post('/api/movimentacoes').send({
      contaId: conta.id, data: hoje, status: 'pendente', valor: '10', ...o,
    }).expect(201);
    await mk({ tipo: 'despesa', descricao: 'Vencida', categoriaId: alimentacao.id, data: addDias(hoje, -3) });
    await mk({ tipo: 'despesa', descricao: 'Vence logo', categoriaId: alimentacao.id, data: addDias(hoje, 2) });
    await mk({ tipo: 'receita', descricao: 'Recebida', categoriaId: salario.id, status: 'efetivada' });

    const despesas = (await agent.get('/api/movimentacoes?tipo=despesa').expect(200)).body;
    assert.equal(despesas.total, 2);
    assert.equal(despesas.somaValor, '20.00');
    assert.ok(despesas.itens.find((m) => m.descricao === 'Vencida').vencida);
    assert.ok(despesas.itens.find((m) => m.descricao === 'Vence logo').vence_em_breve);

    const vencidas = (await agent.get('/api/movimentacoes?status=vencida').expect(200)).body;
    assert.deepEqual(vencidas.itens.map((m) => m.descricao), ['Vencida']);

    const periodo = (await agent.get(`/api/movimentacoes?inicio=${hoje}&fim=${hoje}`).expect(200)).body;
    assert.equal(periodo.total, 1);

    const busca = (await agent.get('/api/movimentacoes?busca=logo').expect(200)).body;
    assert.equal(busca.total, 1);
  });
});

describe('Isolamento entre usuários (RF01.6, RN10)', () => {
  test('um usuário não acessa dados de outro', async () => {
    const a = await contexto();
    const b = await novoUsuario(app);
    const mov = (await a.agent.post('/api/movimentacoes').send({
      tipo: 'despesa', descricao: 'Privada', valor: '5', categoriaId: a.alimentacao.id,
      contaId: a.conta.id, data: hoje, status: 'pendente',
    }).expect(201)).body;

    await b.agent.get(`/api/movimentacoes/${mov.id}`).expect(404);
    await b.agent.delete(`/api/movimentacoes/${mov.id}`).expect(404);
    await b.agent.get(`/api/contas/${a.conta.id}`).expect(404);
    assert.equal((await b.agent.get('/api/movimentacoes').expect(200)).body.total, 0);

    // Não pode lançar na conta de outro usuário
    await b.agent.post('/api/movimentacoes').send({
      tipo: 'despesa', descricao: 'Invasão', valor: '5', categoriaId: a.alimentacao.id,
      contaId: a.conta.id, data: hoje, status: 'pendente',
    }).expect(400);
  });
});

describe('Contas, categorias e transferências (RF05, RF06, RF07)', () => {
  test('transferência redistribui saldo sem alterar patrimônio nem relatórios', async () => {
    const { agent, conta } = await contexto();
    const poupanca = (await agent.post('/api/contas').send({
      nome: 'Poupança', tipo: 'poupanca', saldoInicial: '0', dataAbertura: '2024-01-01',
    }).expect(201)).body;

    const antes = (await agent.get('/api/relatorios/resumo').expect(200)).body;
    await agent.post('/api/transferencias').send({
      contaOrigemId: conta.id, contaDestinoId: poupanca.id, valor: '300', data: hoje,
    }).expect(201);
    await agent.post('/api/transferencias').send({
      contaOrigemId: conta.id, contaDestinoId: conta.id, valor: '1', data: hoje,
    }).expect(400);

    assert.equal(await saldoConta(agent, conta.id), '700.00');
    assert.equal(await saldoConta(agent, poupanca.id), '300.00');
    const depois = (await agent.get('/api/relatorios/resumo').expect(200)).body;
    assert.equal(depois.saldoTotal, antes.saldoTotal);
    assert.equal(depois.receitas.total, antes.receitas.total);
    assert.equal(depois.despesas.total, antes.despesas.total);
  });

  test('conta com histórico não é excluída, apenas desativada', async () => {
    const { agent, conta, alimentacao } = await contexto();
    await agent.post('/api/movimentacoes').send({
      tipo: 'despesa', descricao: 'Algo', valor: '5', categoriaId: alimentacao.id,
      contaId: conta.id, data: hoje, status: 'efetivada',
    }).expect(201);
    await agent.delete(`/api/contas/${conta.id}`).expect(409);
    const desativada = (await agent.patch(`/api/contas/${conta.id}/status`).send({ ativa: false }).expect(200)).body;
    assert.equal(desativada.ativa, false);
    await agent.post('/api/movimentacoes').send({
      tipo: 'despesa', descricao: 'Nova', valor: '5', categoriaId: alimentacao.id,
      contaId: conta.id, data: hoje, status: 'pendente',
    }).expect(400);
  });

  test('categorias personalizadas: criar, editar, excluir ou desativar', async () => {
    const { agent, conta } = await contexto();
    const cat = (await agent.post('/api/categorias').send({ nome: 'Pets', tipo: 'despesa', cor: '#ff0000' }).expect(201)).body;
    await agent.post('/api/categorias').send({ nome: 'pets', tipo: 'despesa' }).expect(409);
    await agent.put(`/api/categorias/${cat.id}`).send({ nome: 'Animais', cor: '#00ff00' }).expect(200);

    const predef = await categoriaPorNome(agent, 'despesa', 'Lazer');
    await agent.put(`/api/categorias/${predef.id}`).send({ nome: 'X', cor: '#000000' }).expect(400);

    await agent.post('/api/movimentacoes').send({
      tipo: 'despesa', descricao: 'Ração', valor: '50', categoriaId: cat.id, contaId: conta.id, data: hoje, status: 'pendente',
    }).expect(201);
    await agent.delete(`/api/categorias/${cat.id}`).expect(409);
    await agent.patch(`/api/categorias/${cat.id}/status`).send({ ativa: false }).expect(200);

    const vazia = (await agent.post('/api/categorias').send({ nome: 'Temporária', tipo: 'receita' }).expect(201)).body;
    await agent.delete(`/api/categorias/${vazia.id}`).expect(204);
  });
});

describe('Orçamentos, metas e notificações (RF08, RF09, RF11)', () => {
  test('orçamento calcula utilizado, restante, percentual e alerta', async () => {
    const { agent, conta, alimentacao } = await contexto();
    await agent.post('/api/orcamentos').send({ categoriaId: alimentacao.id, mes, valorLimite: '200' }).expect(201);
    await agent.post('/api/orcamentos').send({ categoriaId: alimentacao.id, mes, valorLimite: '200' }).expect(409);
    await agent.post('/api/movimentacoes').send({
      tipo: 'despesa', descricao: 'Feira', valor: '170', categoriaId: alimentacao.id,
      contaId: conta.id, data: `${mes}-01`, status: 'efetivada',
    }).expect(201);

    const [orc] = (await agent.get(`/api/orcamentos?mes=${mes}`).expect(200)).body;
    assert.equal(orc.utilizado, '170.00');
    assert.equal(orc.restante, '30.00');
    assert.equal(orc.percentual, '85.0');
    assert.equal(orc.situacao, 'alerta');

    const notif = (await agent.get('/api/notificacoes').expect(200)).body;
    assert.ok(notif.itens.some((n) => n.tipo === 'orcamento' && n.nivel === 'aviso'));
  });

  test('metas: percentual, aportes e resgates', async () => {
    const { agent } = await contexto();
    const meta = (await agent.post('/api/metas').send({ nome: 'Viagem', valorAlvo: '1000', valorAcumulado: '250' }).expect(201)).body;
    assert.equal(meta.percentual, '25.0');
    const aporte = (await agent.post(`/api/metas/${meta.id}/aportes`).send({ valor: '750' }).expect(200)).body;
    assert.equal(aporte.concluida, true);
    await agent.post(`/api/metas/${meta.id}/aportes`).send({ valor: '-2000' }).expect(400);

    const notif = (await agent.get('/api/notificacoes').expect(200)).body;
    const concluida = notif.itens.find((n) => n.titulo.startsWith('Meta concluída'));
    assert.ok(concluida);
    await agent.patch(`/api/notificacoes/${concluida.id}/lida`).expect(204);
    const depois = (await agent.get('/api/notificacoes').expect(200)).body;
    assert.equal(depois.itens.find((n) => n.id === concluida.id).lida, true);
  });

  test('despesa vencida gera alerta e some ao ser paga', async () => {
    const { agent, conta, alimentacao } = await contexto();
    const mov = (await agent.post('/api/movimentacoes').send({
      tipo: 'despesa', descricao: 'Conta de luz', valor: '90', categoriaId: alimentacao.id,
      contaId: conta.id, data: addDias(hoje, -1), status: 'pendente',
    }).expect(201)).body;
    let notif = (await agent.get('/api/notificacoes').expect(200)).body;
    assert.ok(notif.itens.some((n) => n.tipo === 'despesa_vencida'));

    await agent.patch(`/api/movimentacoes/${mov.id}/status`).send({ status: 'efetivada' }).expect(200);
    notif = (await agent.get('/api/notificacoes').expect(200)).body;
    assert.ok(!notif.itens.some((n) => n.tipo === 'despesa_vencida'));
  });
});

describe('Relatórios e dashboard (RF02, RF10)', () => {
  test('resumo, categorias, série mensal, evolução e CSV consistentes', async () => {
    const { agent, conta, salario, alimentacao } = await contexto();
    const mk = (o) => agent.post('/api/movimentacoes').send({ contaId: conta.id, data: hoje, ...o }).expect(201);
    await mk({ tipo: 'receita', descricao: 'Salário', valor: '5000', categoriaId: salario.id, status: 'efetivada' });
    await mk({ tipo: 'despesa', descricao: 'Mercado', valor: '800', categoriaId: alimentacao.id, status: 'efetivada' });
    await mk({ tipo: 'despesa', descricao: 'Restaurante; "jantar"', valor: '200', categoriaId: alimentacao.id, status: 'pendente' });

    const resumo = (await agent.get('/api/relatorios/resumo').expect(200)).body;
    assert.equal(resumo.receitas.total, '5000.00');
    assert.equal(resumo.despesas.efetivado, '800.00');
    assert.equal(resumo.despesas.pendente, '200.00');
    assert.equal(resumo.resultado, '4000.00');
    assert.equal(resumo.saldoTotal, '5200.00'); // 1000 inicial + 5000 - 800 + carteira 0

    const cats = (await agent.get('/api/relatorios/categorias?tipo=despesa').expect(200)).body;
    assert.equal(cats[0].total, '1000.00');
    assert.equal(cats[0].percentual, '100.0');

    const mensal = (await agent.get(`/api/relatorios/mensal?inicio=${mes}-01&fim=${hoje}`).expect(200)).body;
    assert.equal(mensal.length, 1);
    assert.equal(mensal[0].despesas, '1000.00');

    const evol = (await agent.get(`/api/relatorios/evolucao-saldo?inicio=${mes}-01&fim=${hoje}`).expect(200)).body;
    assert.equal(evol.at(-1).saldo, '5200.00');

    const dash = (await agent.get('/api/relatorios/dashboard').expect(200)).body;
    assert.equal(dash.serieMensal.length, 6);
    assert.equal(dash.recentes.length, 3);

    const csv = await agent.get('/api/relatorios/exportar.csv').expect(200);
    assert.match(csv.headers['content-type'], /text\/csv/);
    assert.match(csv.text, /"Restaurante; ""jantar"""/);
    assert.match(csv.text, /-800,00/);

    await agent.get('/api/relatorios/resumo?inicio=2025-02-10&fim=2025-01-01').expect(400);
  });
});
