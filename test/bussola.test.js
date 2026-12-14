import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularPainel, diasAbertos } from '../src/calculo.js';
import { abrirBanco, completarDemo, repositorioSqlite } from '../src/banco.js';
import { repositorioMemoria } from '../src/repositorio-memoria.js';
import { criarApi } from '../src/api.js';
import { criarServidor } from '../src/servidor.js';
import { simular } from '../public/simulador.js';

const config = {
  abre: [0, 1, 2, 3, 4, 5, 6],
  meta: 310_000,
  fixo: 50_000,
  margemAlvo: 0.2,
  dicas: { preco: 'p', custo: 'c', volume: 'v' },
};
const hoje = new Date(2026, 11, 11); // 11 de dezembro, 31 dias no mês

const dezDias = (venda, custo) =>
  Array.from({ length: 10 }, (_, i) => {
    const data = `2026-12-${String(i + 1).padStart(2, '0')}`;
    return [
      { data, tipo: 'venda', categoria: 'a', valor: venda },
      { data, tipo: 'custo', categoria: 'b', valor: custo },
    ];
  }).flat();

test('dias abertos respeitam o calendário do ramo', () => {
  assert.equal(diasAbertos(2026, 11, [1, 2, 3, 4, 5]).length, 23);
  assert.equal(diasAbertos(2026, 11, [0, 1, 2, 3, 4, 5, 6]).length, 31);
});

test('projeta o mês pela média dos dias decorridos', () => {
  const p = calcularPainel({ lancamentos: dezDias(10_000, 5_000), config, hoje });
  assert.equal(p.vendas, 100_000);
  assert.equal(p.diasRestantes, 21);
  assert.equal(p.projecao.vendas, 310_000);
  assert.equal(p.projecao.lucro, 310_000 - 155_000 - 50_000);
  assert.equal(p.equilibrio, 100_000);
  assert.equal(p.porDia, 10_000);
  assert.equal(p.sinais.meta, 'verde');
  assert.equal(p.conselho.tom, 'verde');
  assert.equal(p.nota, 100);
});

test('vender hoje nunca piora a previsão', () => {
  const base = dezDias(10_000, 5_000);
  const antes = calcularPainel({ lancamentos: base, config, hoje });
  const venda = (valor) => ({ data: '2026-12-11', tipo: 'venda', categoria: 'a', valor });
  const pouco = calcularPainel({ lancamentos: [...base, venda(100)], config, hoje });
  const muito = calcularPainel({ lancamentos: [...base, venda(40_000)], config, hoje });
  assert.equal(pouco.projecao.vendas, antes.projecao.vendas);
  assert.equal(muito.projecao.vendas, antes.projecao.vendas + 30_000);
});

test('avisa quando o ritmo fica abaixo da meta', () => {
  const p = calcularPainel({ lancamentos: dezDias(8_000, 3_000), config, hoje });
  assert.equal(p.sinais.meta, 'vermelho');
  assert.match(p.conselho.titulo, /20% abaixo da meta/);
});

test('avisa quando o mês vai dar prejuízo', () => {
  const p = calcularPainel({ lancamentos: dezDias(10_000, 9_500), config, hoje });
  assert.ok(p.projecao.lucro < 0);
  assert.equal(p.conselho.tom, 'vermelho');
  assert.equal(p.sinais.equilibrio, 'vermelho');
});

test('mês sem lançamentos não quebra', () => {
  const p = calcularPainel({ lancamentos: [], config, hoje: new Date(2026, 11, 1) });
  assert.equal(p.vendas, 0);
  assert.equal(p.projecao.vendas, 0);
  assert.equal(p.equilibrio, null);
  assert.ok(Number.isFinite(p.nota));
});

test('simulador: preço sobe a venda sem subir o custo', () => {
  const base = { vendas: 100_000, custos: 50_000, despesas: 0, fixo: 30_000 };
  assert.equal(simular(base).lucro, 20_000);
  assert.equal(simular(base, { preco: 0.1 }).lucro, 30_000);
  assert.equal(simular(base, { volume: 0.1 }).lucro, 25_000);
  assert.equal(simular(base, { custo: -0.1 }).lucro, 25_000);
});

test('demonstração não duplica dados ao reabrir', () => {
  const db = abrirBanco();
  const contar = () => db.prepare('SELECT COUNT(*) n FROM lancamentos').get().n;
  completarDemo(db, hoje);
  const antes = contar();
  completarDemo(db, hoje);
  assert.equal(contar(), antes);
  completarDemo(db, new Date(2026, 11, 12));
  assert.ok(contar() > antes);
});

test('lançar e apagar mudam o painel; entradas ruins são recusadas', () => {
  const db = abrirBanco();
  completarDemo(db, hoje);
  const api = criarApi(repositorioSqlite(db), () => hoje);
  const antes = api.painel('padaria').vendas;
  const { id } = api.lancar({ ramo: 'padaria', tipo: 'venda', categoria: 'Pães', valor: 5_000 });
  assert.equal(api.painel('padaria').vendas, antes + 5_000);
  api.apagar(id);
  assert.equal(api.painel('padaria').vendas, antes);

  const ruim = { ramo: 'padaria', tipo: 'venda', categoria: 'Pães', valor: 100 };
  assert.throws(() => api.lancar({ ...ruim, valor: -1 }), /valor/);
  assert.throws(() => api.lancar({ ...ruim, valor: 1.5 }), /valor/);
  assert.throws(() => api.lancar({ ...ruim, data: '2026-12-31' }), /futuro/);
  assert.throws(() => api.lancar({ ...ruim, data: '2026-02-30' }), /Data/);
  assert.throws(() => api.painel('__proto__'), /Ramo/);
  assert.throws(() => api.apagar(1), /não encontrado/);
});

test('servidor entrega a página e protege os arquivos e a API', async (t) => {
  const db = abrirBanco();
  const servidor = criarServidor(db, () => hoje);
  await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
  t.after(() => servidor.close());
  const base = `http://127.0.0.1:${servidor.address().port}`;

  assert.equal((await fetch(base + '/')).status, 200);
  assert.equal((await fetch(base + '/api/painel?ramo=clinica')).status, 200);
  assert.equal((await fetch(base + '/..%2fpackage.json')).status, 404);
  const semJson = await fetch(base + '/api/lancamentos', { method: 'POST', body: 'x' });
  assert.equal(semJson.status, 415);
});

test('a demonstração online calcula o mesmo que o sistema local', () => {
  const db = abrirBanco();
  completarDemo(db, hoje);
  const local = criarApi(repositorioSqlite(db), () => hoje);
  const guardado = new Map();
  const armazem = { getItem: (k) => guardado.get(k) ?? null, setItem: (k, v) => guardado.set(k, v) };
  const novaDemo = () => criarApi(repositorioMemoria(armazem, () => hoje), () => hoje);

  for (const ramo of ['padaria', 'clinica', 'oficina']) {
    assert.deepEqual(novaDemo().painel(ramo).projecao, local.painel(ramo).projecao);
  }

  const antes = novaDemo().painel('padaria').vendas;
  const { id } = novaDemo().lancar({ ramo: 'padaria', tipo: 'venda', categoria: 'Pães', valor: 700 });
  assert.equal(novaDemo().painel('padaria').vendas, antes + 700); // continua após recarregar
  novaDemo().apagar(id);
  assert.equal(novaDemo().painel('padaria').vendas, antes);

  guardado.set('bussola.demo', 'lixo');
  assert.equal(novaDemo().painel('padaria').vendas, antes);
});
