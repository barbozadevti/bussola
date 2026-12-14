// Cálculo do cenário "E se?". Usado pelo navegador e pelos testes.
// Os ajustes são frações: 0.05 significa +5%.
export function simular(base, { preco = 0, volume = 0, custo = 0, fixo = 0 } = {}) {
  const vendas = base.vendas * (1 + preco) * (1 + volume);
  const custos = base.custos * (1 + volume) * (1 + custo);
  const despesasFixas = base.fixo * (1 + fixo);
  const lucro = vendas - custos - base.despesas - despesasFixas;
  return {
    vendas: Math.round(vendas),
    lucro: Math.round(lucro),
    margem: vendas > 0 ? lucro / vendas : 0,
  };
}
