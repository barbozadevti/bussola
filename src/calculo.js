// Regras do painel. Funções puras: recebem os lançamentos e a data de hoje.
// Todo dinheiro é inteiro em centavos.

export const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const deIso = (s) => {
  const [a, m, d] = s.split('-').map(Number);
  return new Date(a, m - 1, d);
};

export const diasNoMes = (ano, mes) => new Date(ano, mes + 1, 0).getDate();

export function diasAbertos(ano, mes, abre, de = 1, ate = diasNoMes(ano, mes)) {
  const dias = [];
  for (let d = de; d <= ate; d++) {
    if (abre.includes(new Date(ano, mes, d).getDay())) dias.push(d);
  }
  return dias;
}

const soma = (lista, tipo) =>
  lista.filter((l) => l.tipo === tipo).reduce((t, l) => t + l.valor, 0);

const reais = (centavos) =>
  (centavos / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  });

const pct = (f) => `${Math.round(f * 100)}%`;

const limitar = (n, min, max) => Math.min(max, Math.max(min, n));

export function calcularPainel({ lancamentos, config, hoje }) {
  const ano = hoje.getFullYear();
  const mes = hoje.getMonth();
  const dia = hoje.getDate();
  const total = diasNoMes(ano, mes);
  const prefixo = iso(hoje).slice(0, 7);
  const hojeIso = iso(hoje);

  const doMes = lancamentos.filter((l) => l.data.startsWith(prefixo) && l.data <= hojeIso);
  const vendas = soma(doMes, 'venda');
  const custos = soma(doMes, 'custo');
  const despesas = soma(doMes, 'despesa');

  // Hoje ainda está em andamento: a média usa só os dias já encerrados.
  const passados = doMes.filter((l) => l.data < hojeIso);
  const deHoje = doMes.filter((l) => l.data === hojeIso);
  const vendasPassadas = soma(passados, 'venda');
  const custosPassados = soma(passados, 'custo');
  const vendasHoje = soma(deHoje, 'venda');
  const vendeuHoje = vendasHoje > 0;
  const hojeAberto = config.abre.includes(hoje.getDay());
  const decorridos = diasAbertos(ano, mes, config.abre, 1, dia - 1);
  const futuros = diasAbertos(ano, mes, config.abre, dia + 1);
  const restantes = futuros.length + (hojeAberto ? 1 : 0);

  // Mês anterior: referência de comparação e base quando o mês acabou de começar.
  const ant = new Date(ano, mes - 1, 1);
  const prefixoAnt = iso(ant).slice(0, 7);
  const doAnterior = lancamentos.filter((l) => l.data.startsWith(prefixoAnt));
  const vendasAnterior = soma(doAnterior, 'venda');
  const mesmoPeriodo = soma(
    doAnterior.filter((l) => Number(l.data.slice(8)) < dia),
    'venda',
  );

  const diasAnt = diasAbertos(ant.getFullYear(), ant.getMonth(), config.abre).length;
  const mediaDia = decorridos.length
    ? vendasPassadas / decorridos.length
    : diasAnt
      ? vendasAnterior / diasAnt
      : 0;

  const baseRazao =
    vendasPassadas > 0
      ? { v: vendasPassadas, c: custosPassados }
      : { v: vendasAnterior, c: soma(doAnterior, 'custo') };
  const razaoCusto = baseRazao.v > 0 ? baseRazao.c / baseRazao.v : 0;

  // Hoje vale pelo menos um dia médio; vendendo mais que isso, a previsão sobe.
  const esperadoHoje = hojeAberto ? Math.max(vendasHoje, mediaDia) : vendasHoje;
  const custoEsperadoHoje = Math.max(custos - custosPassados, esperadoHoje * razaoCusto);
  const projVendas = Math.round(vendasPassadas + esperadoHoje + mediaDia * futuros.length);
  const projCustos = Math.round(
    custosPassados + custoEsperadoHoje + mediaDia * futuros.length * razaoCusto,
  );
  const projLucro = projVendas - projCustos - despesas - config.fixo;
  const margem = projVendas > 0 ? projLucro / projVendas : 0;

  const contribuicao = 1 - razaoCusto;
  // Sem venda nenhuma não se conhece a razão de custo, então não há equilíbrio.
  const equilibrio =
    baseRazao.v > 0 && contribuicao > 0 ? Math.round((config.fixo + despesas) / contribuicao) : null;

  const falta = Math.max(0, config.meta - (hojeAberto ? vendasPassadas : vendas));
  const porDia = restantes > 0 ? Math.ceil(falta / restantes) : falta;
  const atingimento = config.meta > 0 ? projVendas / config.meta : 0;

  const sinal = (bom, atencao) => (bom ? 'verde' : atencao ? 'amarelo' : 'vermelho');
  const sinais = {
    meta: sinal(atingimento >= 1, atingimento >= 0.9),
    margem: sinal(margem >= config.margemAlvo, margem >= config.margemAlvo * 0.6),
    equilibrio: sinal(
      equilibrio !== null && vendas >= equilibrio,
      equilibrio !== null && projVendas >= equilibrio,
    ),
  };

  const nota = Math.round(
    // Meta: zero abaixo de 75% do alvo, máximo ao atingir 100%.
    limitar((atingimento - 0.75) / 0.25, 0, 1) * 40 +
      limitar(margem / config.margemAlvo, 0, 1) * 40 +
      (equilibrio !== null ? limitar(projVendas / Math.max(1, equilibrio), 0, 1) : 0) * 20,
  );

  // Série acumulada: realizado até hoje e projeção até o fim do mês.
  const porData = new Map();
  for (const l of doMes) {
    if (l.tipo === 'venda') porData.set(l.data, (porData.get(l.data) || 0) + l.valor);
  }
  const serie = [];
  let acumulado = 0;
  let projetado = 0;
  for (let d = 1; d <= total; d++) {
    const data = `${prefixo}-${String(d).padStart(2, '0')}`;
    if (d < dia) {
      acumulado += porData.get(data) || 0;
      projetado = acumulado;
      serie.push({ dia: d, real: acumulado, projecao: d === dia - 1 ? acumulado : null });
    } else if (d === dia) {
      projetado += esperadoHoje;
      serie.push({ dia: d, real: vendeuHoje ? acumulado + vendasHoje : null, projecao: Math.round(projetado) });
    } else {
      if (config.abre.includes(new Date(ano, mes, d).getDay())) projetado += mediaDia;
      serie.push({ dia: d, real: null, projecao: Math.round(projetado) });
    }
  }

  // Média de vendas por dia da semana (últimos 90 dias).
  const corte = iso(new Date(ano, mes, dia - 90));
  const porDiaSemana = Array.from({ length: 7 }, () => new Map());
  for (const l of lancamentos) {
    if (l.tipo !== 'venda' || l.data <= corte || l.data > hojeIso) continue;
    const mapa = porDiaSemana[deIso(l.data).getDay()];
    mapa.set(l.data, (mapa.get(l.data) || 0) + l.valor);
  }
  const semana = porDiaSemana.map((m) =>
    m.size ? Math.round([...m.values()].reduce((a, b) => a + b, 0) / m.size) : 0,
  );

  const categorias = new Map();
  for (const l of doMes) {
    if (l.tipo === 'custo') categorias.set(l.categoria, (categorias.get(l.categoria) || 0) + l.valor);
  }
  const gastos = [...categorias]
    .map(([nome, valor]) => ({ nome, valor }))
    .sort((a, b) => b.valor - a.valor);

  const painel = {
    hoje: hojeIso,
    vendas,
    custos,
    despesas,
    fixo: config.fixo,
    meta: config.meta,
    margemAlvo: config.margemAlvo,
    mediaDia: Math.round(mediaDia),
    diasRestantes: restantes,
    projecao: { vendas: projVendas, custos: projCustos, lucro: projLucro },
    margem,
    atingimento,
    equilibrio,
    porDia,
    comparativo: mesmoPeriodo > 0 ? vendasPassadas / mesmoPeriodo - 1 : null,
    sinais,
    nota,
    serie,
    semana,
    gastos,
  };
  painel.conselho = aconselhar(painel, config);
  return painel;
}

function aconselhar(p, config) {
  const abaixoDaMeta = p.meta - p.projecao.vendas;
  let tom;
  let titulo;
  let texto;

  if (p.projecao.lucro < 0) {
    tom = 'vermelho';
    titulo = 'No ritmo atual o mês fecha no prejuízo.';
    texto = `A projeção é de ${reais(p.projecao.lucro)}. ` +
      (p.equilibrio ? `O mês precisa de ${reais(p.equilibrio)} em vendas só para empatar.` : 'O custo está maior que a venda.');
  } else if (abaixoDaMeta > 0) {
    tom = p.sinais.meta === 'vermelho' ? 'vermelho' : 'amarelo';
    titulo = `No ritmo atual você fecha o mês ${pct(abaixoDaMeta / p.meta)} abaixo da meta.`;
    texto = p.diasRestantes > 0
      ? `Para alcançar, venda ${reais(p.porDia)} em cada um dos ${p.diasRestantes} dias abertos que restam. A média atual é ${reais(p.mediaDia)}.`
      : `Faltaram ${reais(p.meta - p.vendas)} para a meta.`;
  } else if (p.margem < p.margemAlvo) {
    tom = 'amarelo';
    titulo = 'A meta de vendas está no caminho, mas sobra pouco dinheiro.';
    texto = `Margem projetada de ${pct(p.margem)} contra um alvo de ${pct(p.margemAlvo)}. O problema está no custo, não na venda.`;
  } else {
    tom = 'verde';
    titulo = 'Mês no rumo certo.';
    texto = `Projeção de ${reais(p.projecao.vendas)} em vendas e ${reais(p.projecao.lucro)} de lucro.`;
  }

  const acoes = [];
  if (p.sinais.margem !== 'verde') acoes.push(config.dicas.custo, config.dicas.preco);
  if (p.sinais.meta !== 'verde') acoes.push(config.dicas.volume);
  if (!acoes.length) acoes.push('Guarde parte do lucro como reserva e teste um reajuste pequeno no simulador.', config.dicas.volume);

  return { tom, titulo, texto, acoes: acoes.slice(0, 3) };
}
