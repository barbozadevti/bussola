import { simular } from './simulador.js';
import { desenharCaminho } from './graficos.js';

const $ = (seletor) => document.querySelector(seletor);
const formatar = (c) =>
  (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const curto = (c) => {
  const v = c / 100;
  if (v < 1000) return String(Math.round(v));
  return `${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: v < 10000 ? 1 : 0 })} mil`;
};
const pct = (f) => `${(f * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

// "1.234,56" -> 123456
function paraCentavos(texto) {
  const limpo = texto.replace(/[R$\s]/g, '');
  const normal = limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo;
  return /^\d+(\.\d{1,2})?$/.test(normal) ? Math.round(Number(normal) * 100) : NaN;
}

let painel;
let ramos = [];
let ramo = lerPreferencia('ramo') || 'padaria';
let pedidoAtual = 0;
const cenario = { preco: 0, volume: 0, custo: 0, fixo: 0 };

function lerPreferencia(chave) {
  try { return localStorage.getItem(`bussola.${chave}`); } catch { return null; }
}
function guardar(chave, valor) {
  try { localStorage.setItem(`bussola.${chave}`, valor); } catch { /* sem armazenamento */ }
}

async function api(caminho, metodo = 'GET', corpo) {
  const resposta = await fetch(`/api/${caminho}`, {
    method: metodo,
    headers: corpo ? { 'Content-Type': 'application/json' } : {},
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const dados = await resposta.json();
  if (!resposta.ok) throw new Error(dados.erro || 'Falha no servidor.');
  return dados;
}

function avisar(mensagem) {
  const aviso = $('#aviso');
  aviso.textContent = mensagem;
  aviso.classList.add('visivel');
  clearTimeout(aviso.tempo);
  aviso.tempo = setTimeout(() => aviso.classList.remove('visivel'), 2600);
}

function contar(no, valor, texto = formatar) {
  const de = Number(no.dataset.valor || 0);
  no.dataset.valor = valor;
  no.concluir = () => { cancelAnimationFrame(no.quadro); no.textContent = texto(valor); };
  cancelAnimationFrame(no.quadro);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden) {
    no.textContent = texto(valor);
    return;
  }
  const inicio = performance.now();
  const passo = (agora) => {
    // O carimbo do quadro pode ser anterior ao início: não deixar ficar negativo.
    const t = Math.min(1, Math.max(0, (agora - inicio) / 800));
    no.textContent = texto(de + (valor - de) * (1 - (1 - t) ** 3));
    if (t < 1) no.quadro = requestAnimationFrame(passo);
  };
  no.quadro = requestAnimationFrame(passo);
}

function item(tag, texto, classe) {
  const no = document.createElement(tag);
  if (texto !== undefined) no.textContent = texto;
  if (classe) no.className = classe;
  return no;
}

async function carregar() {
  const pedido = ++pedidoAtual;
  try {
    const dados = await api(`painel?ramo=${encodeURIComponent(ramo)}`);
    if (pedido !== pedidoAtual) return; // chegou atrasado
    painel = dados;
    mostrar();
  } catch (erro) {
    avisar(erro.message);
  }
}

function mostrar() {
  const p = painel;
  $('#empresa').textContent = p.nome;
  for (const b of $('#ramos').children) b.setAttribute('aria-pressed', b.dataset.ramo === ramo);

  $('#data-hoje').textContent = new Date(`${p.hoje}T12:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  $('#heroi').dataset.tom = p.conselho.tom;
  $('#titulo').textContent = p.conselho.titulo;
  $('#texto').textContent = p.conselho.texto;
  $('#lista-acoes').replaceChildren(...p.conselho.acoes.map((a) => item('li', a)));
  contar($('#nota'), p.nota, (v) => Math.round(v));
  $('#arco').style.strokeDashoffset = 326.73 * (1 - p.nota / 100);
  $('#medidor').setAttribute('aria-label', `Saúde do mês: ${p.nota} de 100`);

  for (const c of document.querySelectorAll('.kpi')) c.dataset.sinal = p.sinais[c.dataset.kpi];

  contar($('#k-proj'), p.projecao.vendas);
  const comparativo = p.comparativo === null ? '' : ` · ${p.comparativo >= 0 ? '▲' : '▼'} ${pct(Math.abs(p.comparativo))} sobre o mesmo período do mês passado`;
  $('#k-proj-sub').textContent = `${pct(p.atingimento)} da meta de ${formatar(p.meta)}${comparativo}`;
  $('#k-proj-barra').style.width = `${Math.min(100, p.atingimento * 100)}%`;

  contar($('#k-margem'), p.margem, pct);
  $('#k-margem-sub').textContent = `Lucro previsto de ${formatar(p.projecao.lucro)} · alvo ${pct(p.margemAlvo)}`;
  $('#k-margem-barra').style.width = `${Math.max(0, Math.min(100, (p.margem / p.margemAlvo) * 100))}%`;

  if (p.equilibrio === null) {
    $('#k-equi').textContent = '—';
    $('#k-equi-sub').textContent = 'Lance as primeiras vendas para calcular.';
    $('#k-equi-barra').style.width = '0';
  } else {
    contar($('#k-equi'), p.equilibrio);
    const resta = p.equilibrio - p.vendas;
    $('#k-equi-sub').textContent = resta <= 0
      ? `Custos do mês já cobertos. Sobraram ${formatar(-resta)} em vendas acima do ponto.`
      : `Faltam ${formatar(resta)} em vendas para pagar o mês.`;
    $('#k-equi-barra').style.width = `${Math.min(100, (p.vendas / Math.max(1, p.equilibrio)) * 100)}%`;
  }

  desenharCaminho($('#grafico'), p, formatar, curto);
  mostrarSemana();
  mostrarGastos();
  mostrarRecentes();
  atualizarCenario();
}

function mostrarSemana() {
  const maior = Math.max(...painel.semana, 1);
  $('#semana').replaceChildren(...painel.semana.map((valor, i) => {
    const coluna = item('div', undefined, valor === maior ? 'melhor' : '');
    coluna.title = `${DIAS[i]}: ${valor ? formatar(valor) : 'fechado'}`;
    const barra = item('i');
    barra.style.height = `${(valor / maior) * 80}%`;
    coluna.append(item('span', valor ? curto(valor) : '–'), barra, item('span', DIAS[i]));
    return coluna;
  }));
}

function mostrarGastos() {
  $('#titulo-gastos').textContent = `${painel.rotulos.custo}: para onde vai`;
  const total = painel.gastos.reduce((t, g) => t + g.valor, 0);
  const alvo = $('#gastos');
  if (!total) return alvo.replaceChildren(item('p', 'Nenhum custo lançado neste mês.', 'vazio'));
  alvo.replaceChildren(...painel.gastos.slice(0, 4).map((g) => {
    const linha = item('div', undefined, 'gasto');
    const topo = item('div');
    topo.append(item('span', g.nome), item('span', `${formatar(g.valor)} · ${pct(g.valor / total)}`));
    const barra = item('div', undefined, 'barra');
    const cheio = item('i');
    cheio.style.width = `${(g.valor / total) * 100}%`;
    barra.append(cheio);
    linha.append(topo, barra);
    return linha;
  }));
}

function mostrarRecentes() {
  const lista = $('#recentes');
  if (!painel.recentes.length) {
    return lista.replaceChildren(item('li', 'Nada ainda. Use "+ Lançar" e veja o painel reagir.', 'vazio'));
  }
  lista.replaceChildren(...painel.recentes.map((l) => {
    const li = item('li');
    const info = item('span', l.descricao || l.categoria);
    info.append(item('small', `${l.tipo} · ${l.data.split('-').reverse().join('/')}`));
    const apagar = item('button', '✕', 'link');
    apagar.setAttribute('aria-label', `Apagar lançamento de ${formatar(l.valor)}`);
    apagar.onclick = async () => {
      try {
        await api(`lancamentos/${l.id}`, 'DELETE', {});
        avisar('Lançamento apagado.');
        carregar();
      } catch (erro) { avisar(erro.message); }
    };
    li.append(info, item('b', formatar(l.valor), l.tipo === 'venda' ? 'sobe' : 'desce'), apagar);
    return li;
  }));
}

/* ---------- Simulador ---------- */
const AJUSTES = [
  ['preco', 'Preço', -15, 15],
  ['volume', 'Quantidade vendida', -30, 30],
  ['custo', 'Custo dos insumos', -20, 20],
  ['fixo', 'Custo fixo', -20, 20],
];

for (const [chave, rotulo, min, max] of AJUSTES) {
  const caixa = item('div', undefined, 'ajuste');
  const label = item('label', rotulo);
  label.htmlFor = `s-${chave}`;
  const saida = item('output', '0%');
  label.append(saida);
  const faixa = Object.assign(document.createElement('input'), { type: 'range', id: `s-${chave}`, min, max, step: 1, value: 0 });
  faixa.oninput = () => {
    cenario[chave] = Number(faixa.value) / 100;
    saida.textContent = `${faixa.value > 0 ? '+' : ''}${faixa.value}%`;
    atualizarCenario();
  };
  caixa.append(label, faixa);
  $('#controles').append(caixa);
}

function atualizarCenario() {
  if (!painel) return;
  const base = {
    vendas: painel.projecao.vendas,
    custos: painel.projecao.custos,
    despesas: painel.despesas,
    fixo: painel.fixo,
  };
  const s = simular(base, cenario);
  const delta = s.lucro - painel.projecao.lucro;
  $('#s-lucro').textContent = formatar(s.lucro);
  $('#s-lucro').className = s.lucro < 0 ? 'desce' : '';
  $('#s-delta').textContent = delta ? `${delta > 0 ? '▲ +' : '▼ '}${formatar(delta)}` : `margem ${pct(s.margem)}`;
  $('#s-delta').className = delta > 0 ? 'sobe' : delta < 0 ? 'desce' : '';
}

function zerarCenario() {
  for (const [chave] of AJUSTES) {
    const faixa = $(`#s-${chave}`);
    faixa.value = 0;
    faixa.oninput();
  }
}

/* ---------- Lançamentos e ajustes ---------- */
function preencherCategorias() {
  const form = $('#f-lancar');
  const tipo = form.elements.tipo.value;
  form.elements.categoria.replaceChildren(...painel.categorias[tipo].map((c) => item('option', c)));
}

function abrirLancamento() {
  if (!painel) return;
  const form = $('#f-lancar');
  form.reset();
  form.querySelector('.erro').textContent = '';
  $('#r-venda').textContent = painel.rotulos.venda;
  $('#r-custo').textContent = painel.rotulos.custo.split(' ')[0];
  form.elements.data.value = painel.hoje;
  form.elements.data.max = painel.hoje;
  preencherCategorias();
  $('#d-lancar').showModal();
  form.elements.valor.focus();
}

function abrirAjustes() {
  if (!painel) return;
  const form = $('#f-ajustar');
  form.querySelector('.erro').textContent = '';
  form.elements.meta.value = (painel.meta / 100).toFixed(2).replace('.', ',');
  form.elements.fixo.value = (painel.fixo / 100).toFixed(2).replace('.', ',');
  $('#d-ajustar').showModal();
}

function aoSalvar(form, acao) {
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const botao = ev.submitter;
    botao.disabled = true;
    try {
      await acao(form.elements);
      form.closest('dialog').close();
      await carregar();
    } catch (erro) {
      form.querySelector('.erro').textContent = erro.message;
    } finally {
      botao.disabled = false;
    }
  });
}

aoSalvar($('#f-lancar'), async (campos) => {
  const valor = paraCentavos(campos.valor.value);
  if (!(valor > 0)) throw new Error('Valor inválido. Exemplo: 150,00');
  await api('lancamentos', 'POST', {
    ramo,
    tipo: campos.tipo.value,
    categoria: campos.categoria.value,
    data: campos.data.value,
    descricao: campos.descricao.value,
    valor,
  });
  avisar(`Lançado: ${formatar(valor)}`);
});

aoSalvar($('#f-ajustar'), async (campos) => {
  const meta = paraCentavos(campos.meta.value);
  const fixo = paraCentavos(campos.fixo.value);
  if (!(meta > 0) || !(fixo >= 0)) throw new Error('Valores inválidos.');
  await api(`ajustes/${ramo}`, 'PUT', { meta, fixo });
  avisar('Meta atualizada.');
});

$('#f-lancar').addEventListener('change', (ev) => {
  if (ev.target.name === 'tipo') preencherCategorias();
});
for (const b of document.querySelectorAll('[data-fechar]')) b.onclick = () => b.closest('dialog').close();

/* ---------- Topo, tema e paleta de comandos ---------- */
function trocarRamo(novo) {
  ramo = novo;
  guardar('ramo', novo);
  zerarCenario();
  carregar();
}

function trocarTema() {
  const novo = document.documentElement.dataset.tema === 'claro' ? 'escuro' : 'claro';
  document.documentElement.dataset.tema = novo;
  guardar('tema', novo);
}

const comandos = () => [
  ['Lançar venda, custo ou despesa', abrirLancamento],
  ['Ajustar meta e custo fixo', abrirAjustes],
  ...ramos.map((r) => [`Ver ${r.rotulo}: ${r.nome}`, () => trocarRamo(r.id)]),
  ['Zerar o simulador', zerarCenario],
  ['Alternar tema claro e escuro', trocarTema],
  ['Gerar relatório (imprimir ou PDF)', () => print()],
];

let visiveis = [];
let escolhido = 0;
const semAcento = (t) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

function filtrar() {
  const termo = semAcento($('#busca').value);
  visiveis = comandos().filter(([nome]) => semAcento(nome).includes(termo));
  escolhido = Math.min(escolhido, Math.max(0, visiveis.length - 1));
  $('#comandos').replaceChildren(...visiveis.map(([nome], i) => {
    const li = item('li', nome);
    li.setAttribute('role', 'option');
    li.setAttribute('aria-selected', i === escolhido);
    li.onclick = () => executar(i);
    return li;
  }));
}

function executar(i) {
  const comando = visiveis[i];
  if (!comando) return;
  $('#paleta').close();
  comando[1]();
}

function abrirPaleta() {
  if ($('#paleta').open) return $('#paleta').close();
  if (document.querySelector('dialog[open]')) return;
  $('#busca').value = '';
  escolhido = 0;
  filtrar();
  $('#paleta').showModal();
}

$('#busca').oninput = () => { escolhido = 0; filtrar(); };
$('#busca').onkeydown = (ev) => {
  if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
    ev.preventDefault();
    const passo = ev.key === 'ArrowDown' ? 1 : -1;
    escolhido = (escolhido + passo + visiveis.length) % (visiveis.length || 1);
    filtrar();
  } else if (ev.key === 'Enter') {
    ev.preventDefault();
    executar(escolhido);
  }
};

addEventListener('keydown', (ev) => {
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') {
    ev.preventDefault();
    abrirPaleta();
  }
});

$('#abrir-paleta').onclick = abrirPaleta;
$('#tema').onclick = trocarTema;
$('#novo').onclick = abrirLancamento;
$('#ajustar').onclick = abrirAjustes;
$('#zerar').onclick = zerarCenario;
$('#imprimir').onclick = () => print();
// Imprime sempre os valores finais, nunca a contagem pela metade.
addEventListener('beforeprint', () => {
  for (const no of document.querySelectorAll('[data-valor]')) no.concluir?.();
});

let espera;
addEventListener('resize', () => {
  clearTimeout(espera);
  espera = setTimeout(() => painel && desenharCaminho($('#grafico'), painel, formatar, curto), 150);
});

/* ---------- Início ---------- */
document.documentElement.dataset.tema = lerPreferencia('tema') || 'escuro';
try {
  ramos = await api('ramos');
  if (!ramos.some((r) => r.id === ramo)) ramo = 'padaria';
  $('#ramos').replaceChildren(...ramos.map((r) => {
    const b = item('button', r.rotulo);
    b.dataset.ramo = r.id;
    b.onclick = () => trocarRamo(r.id);
    return b;
  }));
  await carregar();
} catch (erro) {
  avisar(erro.message);
}
