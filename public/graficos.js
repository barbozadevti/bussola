// Gráfico do caminho até a meta, em SVG puro.
const NS = 'http://www.w3.org/2000/svg';

function el(nome, atributos = {}, texto) {
  const no = document.createElementNS(NS, nome);
  for (const [chave, valor] of Object.entries(atributos)) no.setAttribute(chave, valor);
  if (texto !== undefined) no.textContent = texto;
  return no;
}

export function desenharCaminho(alvo, painel, formatar, curto) {
  alvo.replaceChildren();
  const L = alvo.clientWidth || 800;
  const A = alvo.clientHeight || 280;
  const margem = { e: 52, d: 12, t: 12, b: 24 };
  const { serie, meta } = painel;
  const teto = Math.max(meta, painel.projecao.vendas, 1) * 1.08;
  const x = (dia) => margem.e + ((dia - 1) / (serie.length - 1)) * (L - margem.e - margem.d);
  const y = (v) => A - margem.b - (v / teto) * (A - margem.t - margem.b);

  const svg = el('svg', { viewBox: `0 0 ${L} ${A}`, role: 'img', 'aria-label': `Vendas acumuladas de ${formatar(painel.vendas)}, projeção de ${formatar(painel.projecao.vendas)} para uma meta de ${formatar(meta)}` });
  const degrade = el('linearGradient', { id: 'area', x1: 0, y1: 0, x2: 0, y2: 1 });
  degrade.append(
    el('stop', { offset: 0, style: 'stop-color:var(--violeta);stop-opacity:.45' }),
    el('stop', { offset: 1, style: 'stop-color:var(--violeta);stop-opacity:0' }),
  );
  svg.append(degrade);

  for (let i = 0; i <= 4; i++) {
    const v = (teto / 4) * i;
    svg.append(
      el('line', { x1: margem.e, x2: L - margem.d, y1: y(v), y2: y(v), style: 'stroke:var(--trilho)' }),
      el('text', { x: margem.e - 8, y: y(v) + 4, 'text-anchor': 'end' }, curto(v)),
    );
  }
  for (const d of [1, 8, 15, 22, serie.length]) {
    svg.append(el('text', { x: x(d), y: A - 4, 'text-anchor': 'middle' }, `dia ${d}`));
  }

  svg.append(el('line', { x1: margem.e, x2: L - margem.d, y1: y(meta), y2: y(meta), style: 'stroke:var(--amarelo);stroke-width:1.5;stroke-dasharray:3 5' }));

  const caminho = (pontos) => pontos.map((p, i) => `${i ? 'L' : 'M'}${x(p[0])},${y(p[1])}`).join('');
  const real = serie.filter((s) => s.real !== null).map((s) => [s.dia, s.real]);
  const proj = serie.filter((s) => s.projecao !== null).map((s) => [s.dia, s.projecao]);

  if (real.length) {
    const base = y(0);
    svg.append(
      el('path', { d: `${caminho(real)}L${x(real.at(-1)[0])},${base}L${x(real[0][0])},${base}Z`, fill: 'url(#area)' }),
      el('path', { d: caminho(real), style: 'fill:none;stroke:var(--violeta);stroke-width:3;stroke-linejoin:round' }),
    );
  }
  if (proj.length) {
    svg.append(el('path', { d: caminho(proj), style: 'fill:none;stroke:var(--menta);stroke-width:2.5;stroke-dasharray:7 6' }));
  }

  const guia = el('line', { y1: margem.t, y2: A - margem.b, style: 'stroke:var(--suave);stroke-opacity:.5', visibility: 'hidden' });
  const ponto = el('circle', { r: 5, style: 'fill:var(--fundo);stroke:var(--violeta);stroke-width:3', visibility: 'hidden' });
  svg.append(guia, ponto);

  const dica = document.createElement('div');
  dica.className = 'dica';
  dica.hidden = true;
  alvo.append(svg, dica);

  svg.addEventListener('pointermove', (ev) => {
    const caixa = svg.getBoundingClientRect();
    const px = ((ev.clientX - caixa.left) / caixa.width) * L;
    const indice = Math.round(((px - margem.e) / (L - margem.e - margem.d)) * (serie.length - 1));
    const s = serie[Math.min(serie.length - 1, Math.max(0, indice))];
    const valor = s.real ?? s.projecao;
    guia.setAttribute('x1', x(s.dia));
    guia.setAttribute('x2', x(s.dia));
    ponto.setAttribute('cx', x(s.dia));
    ponto.setAttribute('cy', y(valor));
    guia.setAttribute('visibility', 'visible');
    ponto.setAttribute('visibility', 'visible');
    dica.hidden = false;
    dica.textContent = `Dia ${s.dia} · ${s.real !== null ? 'acumulado' : 'previsto'} ${formatar(valor)}`;
    dica.style.left = `${Math.min(L - 100, Math.max(100, x(s.dia)))}px`;
    dica.style.top = `${Math.max(36, y(valor))}px`;
  });
  svg.addEventListener('pointerleave', () => {
    dica.hidden = true;
    guia.setAttribute('visibility', 'hidden');
    ponto.setAttribute('visibility', 'hidden');
  });
}
