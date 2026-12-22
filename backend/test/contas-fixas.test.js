import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { setupApp, teardown, novoUsuario, categoriaPorNome, db } from './helpers.js';
import { today, toISODate } from '../src/utils/dates.js';
import { gerarParcelasFuturas } from '../src/modules/contas-fixas/contas-fixas.service.js';

let app;
before(async () => { app = await setupApp(); });
after(teardown);

const hoje = today();
const emDias = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return toISODate(d); };

async function contexto() {
  const { agent } = await novoUsuario(app);
  const conta = (await agent.post('/api/contas').send({
    nome: 'Corrente', tipo: 'corrente', saldoInicial: '1000.00', dataAbertura: '2024-01-01',
  }).expect(201)).body;
  const educacao = await categoriaPorNome(agent, 'despesa', 'Educação');
  const dados = {
    nome: 'Faculdade', valor: '300', totalParcelas: 36, primeiroVencimento: hoje,
    categoriaId: educacao.id, contaId: conta.id,
  };
  const criar = async (o = {}) => (await agent.post('/api/contas-fixas').send({ ...dados, ...o }).expect(201)).body;
  const saldo = async () => (await agent.get(`/api/contas/${conta.id}`).expect(200)).body.saldo;
  const pagar = (p, status = 'efetivada') => agent.patch(`/api/movimentacoes/${p.id}/status`).send({ status }).expect(200);
  const obter = async (id) => (await agent.get(`/api/contas-fixas/${id}`).expect(200)).body;
  return { agent, conta, educacao, dados, criar, saldo, pagar, obter };
}

describe('Contas fixas', () => {
  test('gera todas as parcelas pendentes sem alterar o saldo', async () => {
    const { criar, saldo } = await contexto();
    const f = await criar({ primeiroVencimento: '2026-01-10' });
    assert.equal(f.parcelas.length, 36);
    assert.deepEqual(f.parcelas.map((p) => p.numero), Array.from({ length: 36 }, (_, i) => i + 1));
    assert.ok(f.parcelas.every((p) => p.status === 'pendente' && p.valor === '300.00'));
    assert.equal(f.parcelas[0].data, '2026-01-10');
    assert.equal(f.parcelas[35].data, '2028-12-10');
    assert.equal(f.valor_restante, '10800.00');
    assert.equal(f.situacao, 'ativa');
    assert.equal(await saldo(), '1000.00');
  });

  test('vencimento no dia 31 cai no último dia dos meses curtos e volta ao 31', async () => {
    const { criar } = await contexto();
    const f = await criar({ totalParcelas: 4, primeiroVencimento: '2028-01-31' }); // 2028 é bissexto
    assert.deepEqual(f.parcelas.map((p) => p.data), ['2028-01-31', '2028-02-29', '2028-03-31', '2028-04-30']);
  });

  test('parcelas já pagas contam no progresso, mas não geram despesa nem mexem no saldo', async () => {
    const { criar, saldo } = await contexto();
    const f = await criar({ parcelasAnteriores: 10, primeiroVencimento: '2026-12-10' });
    assert.equal(f.parcelas.length, 26);
    assert.equal(f.parcelas[0].numero, 11);
    assert.equal(f.parcelas[0].data, '2026-12-10');
    assert.equal(f.parcelas_pagas, 10);
    assert.equal(f.valor_pago, '3000.00');
    assert.equal(f.valor_restante, '7800.00');
    assert.equal(await saldo(), '1000.00');
  });

  test('marcar e desmarcar "Paguei" atualiza saldo e progresso; pagar todas conclui', async () => {
    const { criar, saldo, pagar, obter } = await contexto();
    const f = await criar({ totalParcelas: 2 });
    await pagar(f.parcelas[0]);
    assert.equal(await saldo(), '700.00');
    assert.equal((await obter(f.id)).parcelas_pagas, 1);
    await pagar(f.parcelas[0], 'pendente');
    assert.equal(await saldo(), '1000.00');
    assert.equal((await obter(f.id)).parcelas_pagas, 0);
    await pagar(f.parcelas[0]);
    await pagar(f.parcelas[1]);
    assert.equal((await obter(f.id)).situacao, 'concluida');
    assert.equal(await saldo(), '400.00');
  });

  test('encerrar remove só as pendentes e registra auditoria', async () => {
    const { agent, criar, saldo, pagar } = await contexto();
    const f = await criar({ totalParcelas: 5 });
    await pagar(f.parcelas[0]);
    const enc = (await agent.post(`/api/contas-fixas/${f.id}/encerrar`).expect(200)).body;
    assert.equal(enc.situacao, 'encerrada');
    assert.deepEqual(enc.parcelas.map((p) => p.numero), [1]);
    assert.equal(await saldo(), '700.00');
    await agent.post(`/api/contas-fixas/${f.id}/encerrar`).expect(409);
    const aud = await db.query('SELECT acao, dados_anteriores FROM auditoria WHERE entidade_id = $1 ORDER BY id', [f.id]);
    assert.deepEqual(aud.map((a) => a.acao), ['criar', 'alterar']);
    assert.equal(aud[1].dados_anteriores.parcelas_removidas.length, 4);
  });

  test('exclusão só é permitida sem parcelas pagas', async () => {
    const { agent, criar, pagar } = await contexto();
    const paga = await criar();
    await pagar(paga.parcelas[0]);
    await agent.delete(`/api/contas-fixas/${paga.id}`).expect(409);
    const nova = await criar({ nome: 'Errada' });
    await agent.delete(`/api/contas-fixas/${nova.id}`).expect(204);
    await agent.get(`/api/contas-fixas/${nova.id}`).expect(404);
    const lista = (await agent.get('/api/contas-fixas').expect(200)).body;
    assert.deepEqual(lista.map((f) => f.id), [paga.id]);
    assert.equal((await agent.get('/api/movimentacoes?busca=Errada').expect(200)).body.total, 0);
  });

  test('parcela avulsa não pode ser excluída enquanto a conta fixa está ativa', async () => {
    const { agent, criar, pagar } = await contexto();
    const f = await criar({ totalParcelas: 3 });
    await pagar(f.parcelas[0]);
    const res = await agent.delete(`/api/movimentacoes/${f.parcelas[0].id}`).expect(409);
    assert.match(res.body.erro, /conta fixa/);
    await agent.post(`/api/contas-fixas/${f.id}/encerrar`).expect(200);
    await agent.delete(`/api/movimentacoes/${f.parcelas[0].id}`).expect(204);
  });

  test('conta e categoria em uso por conta fixa não são excluídas', async () => {
    const { agent, conta, criar } = await contexto();
    const cat = (await agent.post('/api/categorias').send({ nome: 'Cursos', tipo: 'despesa', cor: '#112233' }).expect(201)).body;
    const f = await criar({ categoriaId: cat.id });
    await agent.post(`/api/contas-fixas/${f.id}/encerrar`).expect(200); // sem nenhuma movimentação restante
    assert.match((await agent.delete(`/api/contas/${conta.id}`).expect(409)).body.erro, /contas fixas/);
    assert.match((await agent.delete(`/api/categorias/${cat.id}`).expect(409)).body.erro, /contas fixas/);
  });

  test('dashboard mostra nas recentes só as parcelas do período; orçamento e alertas consideram a do mês', async () => {
    const { agent, criar, educacao } = await contexto();
    await criar({ primeiroVencimento: hoje });
    const dash = (await agent.get('/api/relatorios/dashboard').expect(200)).body;
    assert.deepEqual(dash.recentes.map((m) => m.descricao), ['Faculdade (1/36)']);
    assert.deepEqual(dash.proximasDespesas.map((m) => m.descricao), ['Faculdade (1/36)']);
    await agent.post('/api/orcamentos').send({ categoriaId: educacao.id, mes: hoje.slice(0, 7), valorLimite: '1000' }).expect(201);
    const [orc] = (await agent.get(`/api/orcamentos?mes=${hoje.slice(0, 7)}`).expect(200)).body;
    assert.equal(orc.utilizado, '300.00');
    const { itens } = (await agent.get('/api/notificacoes').expect(200)).body;
    assert.equal(itens.length, 1);
  });

  test('desconta do saldo previsto do mês e entra no total de despesas do mês', async () => {
    const { agent, conta, educacao, criar, pagar } = await contexto();
    const ano = Number(hoje.slice(0, 4)) + 1;
    const janeiro = `/api/relatorios/dashboard?inicio=${ano}-01-01&fim=${ano}-01-31`;
    const dash = async (url = janeiro) => (await agent.get(url).expect(200)).body;
    const mov = (o) => agent.post('/api/movimentacoes').send({
      contaId: conta.id, categoriaId: educacao.id, tipo: 'despesa', status: 'pendente', ...o,
    }).expect(201);
    const f = await criar({ primeiroVencimento: `${ano}-01-10` }); // 300
    await mov({ descricao: 'Outros gastos', valor: '150', data: `${ano}-01-20` });
    await mov({ descricao: 'Fevereiro', valor: '999', data: `${ano}-02-01` }); // fora do período

    let d = await dash();
    assert.equal(d.resumo.despesas.total, '450.00');
    assert.equal(d.resumo.saldoTotal, '1000.00');
    assert.equal(d.resumo.saldoPrevisto, '550.00');
    assert.deepEqual(d.contasFixas.despesas, { quantidade: 1, efetivadas: 0, total: '300.00', pendente: '300.00' });
    assert.equal(d.contasFixas.receitas.quantidade, 0);
    assert.deepEqual(d.contasFixas.itens.map((m) => m.descricao), ['Faculdade (1/36)']);

    // Pagar move o valor para o saldo real; a previsão não muda (sem descontar duas vezes).
    await pagar(f.parcelas[0]);
    d = await dash();
    assert.equal(d.resumo.saldoTotal, '700.00');
    assert.equal(d.resumo.saldoPrevisto, '550.00');
    assert.equal(d.contasFixas.despesas.efetivadas, 1);

    assert.equal((await dash('/api/relatorios/dashboard?inicio=2024-01-01&fim=2024-01-31')).resumo.saldoPrevisto, null);
  });

  test('receita fixa sem prazo entra no saldo previsto e, ao receber, no saldo real', async () => {
    const { agent, criar, saldo, pagar } = await contexto();
    const salario = await categoriaPorNome(agent, 'receita', 'Salário');
    const f = await criar({
      tipo: 'receita', nome: 'Salário', valor: '2000', totalParcelas: null, categoriaId: salario.id, primeiroVencimento: hoje,
    });
    assert.equal(f.tipo, 'receita');
    assert.equal(f.situacao, 'ativa');
    assert.equal(f.parcelas.length, 12);
    const receitas = (await agent.get('/api/movimentacoes?tipo=receita').expect(200)).body;
    assert.equal(receitas.total, 12);
    assert.ok(receitas.itens.every((m) => m.descricao === 'Salário' && m.status === 'pendente'));
    assert.equal(await saldo(), '1000.00');
    const dash = async () => (await agent.get('/api/relatorios/dashboard').expect(200)).body;
    assert.equal((await dash()).resumo.saldoPrevisto, '3000.00');
    assert.equal((await dash()).contasFixas.receitas.total, '2000.00');
    await pagar(f.parcelas[0]);
    assert.equal(await saldo(), '3000.00');
    assert.equal((await dash()).resumo.saldoPrevisto, '3000.00');
  });

  test('conta sem prazo ganha novos meses com o tempo, sem duplicar, até ser encerrada', async () => {
    const { agent, criar, obter } = await contexto();
    const f = await criar({ nome: 'Aluguel', totalParcelas: null, primeiroVencimento: hoje });
    const comPrazo = await criar({ totalParcelas: 3 });
    await gerarParcelasFuturas();
    assert.equal((await obter(f.id)).parcelas.length, 12);

    const daqui3 = new Date(Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7)) - 1 + 3, 1);
    await gerarParcelasFuturas(toISODate(daqui3));
    await gerarParcelasFuturas(toISODate(daqui3));
    const { parcelas } = await obter(f.id);
    assert.deepEqual(parcelas.map((p) => p.numero), Array.from({ length: 15 }, (_, i) => i + 1));
    assert.equal((await obter(comPrazo.id)).parcelas.length, 3);

    await agent.post(`/api/contas-fixas/${f.id}/encerrar`).expect(200);
    await gerarParcelasFuturas(toISODate(daqui3));
    assert.equal((await obter(f.id)).parcelas.length, 0);
  });

  test('conta sem prazo pode ser encerrada mesmo sem pendentes', async () => {
    const { agent, criar, pagar } = await contexto();
    const f = await criar({ totalParcelas: null });
    for (const p of f.parcelas) await pagar(p);
    assert.equal((await agent.get(`/api/contas-fixas/${f.id}`).expect(200)).body.situacao, 'ativa');
    await agent.post(`/api/contas-fixas/${f.id}/encerrar`).expect(200);
  });

  test('editar vale para as pendentes de hoje em diante; pagas e atrasadas não mudam', async () => {
    const { agent, criar, pagar } = await contexto();
    const saude = await categoriaPorNome(agent, 'despesa', 'Saúde');
    const outra = (await agent.post('/api/contas').send({
      nome: 'Outra', tipo: 'corrente', saldoInicial: '0', dataAbertura: '2024-01-01',
    }).expect(201)).body;
    const [ano, mes] = hoje.split('-').map(Number);
    const inicio = toISODate(new Date(ano, mes - 1 - 2, 1)); // 2 parcelas em meses anteriores
    const f = await criar({ totalParcelas: 12, parcelasAnteriores: 3, primeiroVencimento: inicio });
    await pagar(f.parcelas[0]);
    const depois = (await agent.put(`/api/contas-fixas/${f.id}`).send({
      nome: 'Curso', valor: '350.50', totalParcelas: 14, diaVencimento: 31, categoriaId: saude.id, contaId: outra.id,
    }).expect(200)).body;

    assert.equal(depois.parcelas.length, 11);
    assert.equal(depois.parcelas_pagas, 4);
    assert.equal(depois.valor_pago, '1200.00'); // valor antigo, inclusive nas pagas antes do cadastro
    for (const p of depois.parcelas) {
      const antiga = f.parcelas.find((x) => x.numero === p.numero);
      const mov = (await agent.get(`/api/movimentacoes/${p.id}`).expect(200)).body;
      if (antiga && antiga.data < hoje) {
        assert.deepEqual([p.valor, p.data, mov.descricao, mov.conta_id], ['300.00', antiga.data, `Faculdade (${p.numero}/12)`, f.conta_id]);
      } else {
        const alvo = new Date(ano, mes - 1 - 2 + (p.numero - 4) + 1, 0); // último dia do mês da parcela
        assert.deepEqual([p.valor, p.data, mov.descricao, mov.conta_id, mov.categoria_id],
          ['350.50', toISODate(alvo), `Curso (${p.numero}/14)`, outra.id, saude.id]);
      }
    }
  });

  test('editar preserva o ajuste de um mês específico quando o valor não muda', async () => {
    const { agent, dados, criar, obter } = await contexto();
    const f = await criar({ totalParcelas: 3 });
    const m = (await agent.get(`/api/movimentacoes/${f.parcelas[1].id}`)).body;
    await agent.put(`/api/movimentacoes/${m.id}`).send({
      descricao: m.descricao, valor: '280', categoriaId: m.categoria_id, contaId: m.conta_id, data: m.data, status: 'pendente',
    }).expect(200);
    const edicao = { valor: '300', totalParcelas: 3, categoriaId: dados.categoriaId, contaId: dados.contaId, diaVencimento: f.dia_vencimento };
    await agent.put(`/api/contas-fixas/${f.id}`).send({ ...edicao, nome: 'Novo nome' }).expect(200);
    assert.deepEqual((await obter(f.id)).parcelas.map((p) => p.valor), ['300.00', '280.00', '300.00']);
  });

  test('editar o total remove ou recusa parcelas conforme o que já foi pago', async () => {
    const { agent, dados, criar, pagar } = await contexto();
    const f = await criar({ totalParcelas: 6 });
    await pagar(f.parcelas[0]);
    await pagar(f.parcelas[1]);
    const editar = (o, status) => agent.put(`/api/contas-fixas/${f.id}`).send({
      nome: 'Faculdade', valor: '300', totalParcelas: 6, diaVencimento: f.dia_vencimento,
      categoriaId: dados.categoriaId, contaId: dados.contaId, ...o,
    }).expect(status);
    await editar({ totalParcelas: 1 }, 400);
    await editar({ totalParcelas: null }, 400);
    await editar({ diaVencimento: 32 }, 400);
    await editar({ valor: '0' }, 400);
    assert.equal((await editar({ totalParcelas: 4 }, 200)).body.parcelas.length, 4);
    assert.equal((await editar({ totalParcelas: 2 }, 200)).body.situacao, 'concluida');
    await editar({}, 409);
    const { agent: outro } = await novoUsuario(app);
    await outro.put(`/api/contas-fixas/${f.id}`).send({ ...dados, diaVencimento: 5 }).expect(404);
  });

  test('novos meses de conta sem prazo usam o valor e o dia editados', async () => {
    const { agent, dados, criar, obter } = await contexto();
    const f = await criar({ totalParcelas: null });
    await agent.put(`/api/contas-fixas/${f.id}`).send({
      nome: 'Aluguel', valor: '900', totalParcelas: null, diaVencimento: 28, categoriaId: dados.categoriaId, contaId: dados.contaId,
    }).expect(200);
    await gerarParcelasFuturas(toISODate(new Date(Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7)) + 1, 1)));
    const ultima = (await obter(f.id)).parcelas.at(-1);
    assert.equal(ultima.numero, 14);
    assert.equal(ultima.valor, '900.00');
    assert.equal(ultima.data.slice(8), '28');
  });

  test('dashboard: recentes do período por tipo, futuras por último, e vencimentos dos próximos 30 dias', async () => {
    const { agent, conta, educacao } = await contexto();
    const salario = await categoriaPorNome(agent, 'receita', 'Salário');
    const mov = (tipo, descricao, data, status = 'pendente') => agent.post('/api/movimentacoes').send({
      tipo, descricao, valor: '10', data, status, contaId: conta.id, categoriaId: tipo === 'receita' ? salario.id : educacao.id,
    }).expect(201);
    for (let i = 1; i <= 6; i += 1) await mov('despesa', `D${i}`, emDias(-i), 'efetivada');
    await mov('receita', 'R', emDias(-20), 'efetivada');
    await mov('despesa', 'Fora do período', emDias(-60), 'efetivada');
    await mov('receita', 'Futura longe', emDias(9));
    await mov('receita', 'Futura perto', emDias(3));
    await mov('despesa', 'Vence em 25 dias', emDias(25));
    await mov('despesa', 'Vence em 40 dias', emDias(40));

    const dash = (await agent.get(`/api/relatorios/dashboard?inicio=${emDias(-30)}&fim=${emDias(10)}`).expect(200)).body;
    assert.deepEqual(dash.recentes.map((m) => m.descricao), ['D1', 'D2', 'D3', 'D4', 'D5', 'R', 'Futura perto', 'Futura longe']);
    assert.deepEqual(dash.proximasDespesas.map((m) => m.descricao), ['Vence em 25 dias']);

    const lista = (await agent.get(`/api/movimentacoes?inicio=${emDias(-30)}&fim=${emDias(10)}`).expect(200)).body;
    assert.equal(lista.total, 9);
    assert.equal(lista.resultado, '-30.00');
  });

  test('destaca parcela vencida', async () => {
    const { criar } = await contexto();
    const f = await criar({ totalParcelas: 2, primeiroVencimento: emDias(-3) });
    assert.deepEqual(f.parcelas.map((p) => p.vencida), [true, false]);
  });

  test('valida os dados', async () => {
    const { agent, dados } = await contexto();
    const salario = await categoriaPorNome(agent, 'receita', 'Salário');
    for (const invalido of [
      { nome: ' ' }, { valor: '0' }, { totalParcelas: 0 }, { totalParcelas: 421 }, { totalParcelas: 1.5 },
      { parcelasAnteriores: 36 }, { parcelasAnteriores: -1 }, { primeiroVencimento: '2026-02-30' },
      { categoriaId: salario.id }, { tipo: 'receita' }, { tipo: 'outro' }, { totalParcelas: undefined },
      { totalParcelas: null, parcelasAnteriores: 3 }, { primeiroVencimento: '0226-01-10' },
    ]) await agent.post('/api/contas-fixas').send({ ...dados, ...invalido }).expect(400);
    assert.deepEqual((await agent.get('/api/contas-fixas').expect(200)).body, []);
  });

  test('um usuário não acessa contas fixas de outro', async () => {
    const a = await contexto();
    const b = await contexto();
    const f = await a.criar();
    assert.deepEqual((await b.agent.get('/api/contas-fixas').expect(200)).body, []);
    await b.agent.get(`/api/contas-fixas/${f.id}`).expect(404);
    await b.agent.post(`/api/contas-fixas/${f.id}/encerrar`).expect(404);
    await b.agent.delete(`/api/contas-fixas/${f.id}`).expect(404);
    await b.agent.post('/api/contas-fixas').send({ ...b.dados, contaId: a.conta.id }).expect(400);
    assert.equal((await a.obter(f.id)).parcelas.length, 36);
  });
});
