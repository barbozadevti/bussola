// Dados fictícios. Usado pelo servidor e pela demonstração no navegador.
import { iso } from './calculo.js';

// Gerador pseudoaleatório determinístico: a demonstração é sempre igual.
function sorteio(semente) {
  let s = [...semente].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Primeiro dia da história fictícia: seis meses antes do mês atual.
export const inicioDemo = (hoje) => new Date(hoje.getFullYear(), hoje.getMonth() - 6, 1);

// Lançamentos de um ramo, de "inicio" até a véspera de "hoje". Valores em centavos.
export function lancamentosDemo(chave, ramo, inicio, hoje) {
  const fim = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 1);
  const lista = [];
  for (let d = inicio; d <= fim; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    if (!ramo.abre.includes(d.getDay())) continue;
    const data = iso(d);
    const acaso = sorteio(chave + data);
    const dia = ramo.vendaMedia * ramo.pesoDia[d.getDay()] * (0.86 + acaso() * 0.26);
    const custo = dia * ramo.custoSobreVenda * (0.93 + acaso() * 0.14);
    const partes = [0.4, 0.27, 0.2, 0.13];
    ramo.categoriasVenda.forEach((categoria, i) => {
      lista.push({ data, tipo: 'venda', categoria, valor: Math.round(dia * partes[i] * 100) });
    });
    ramo.categoriasCusto.forEach((categoria, i) => {
      lista.push({ data, tipo: 'custo', categoria, valor: Math.round(custo * partes[i] * 100) });
    });
  }
  return lista;
}
