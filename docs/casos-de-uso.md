# Casos de uso

```mermaid
flowchart LR
  dono([Dono do negócio])
  gestor([Gerente])

  subgraph Bússola
    c1((Ver a saúde do mês))
    c2((Lançar venda ou custo))
    c3((Simular cenário))
    c4((Ajustar meta e custo fixo))
    c5((Gerar relatório))
  end

  dono --> c1
  dono --> c3
  dono --> c4
  dono --> c5
  gestor --> c1
  gestor --> c2
```

## Ver a saúde do mês
- **Ator principal:** dono do negócio.
- **Pré-condição:** sistema aberto no navegador.
- **Fluxo:** escolhe o ramo; o sistema calcula a projeção; mostra nota, semáforos e ações.
- **Exceção:** sem vendas, o sistema pede os primeiros lançamentos.

## Lançar venda ou custo
- **Fluxo:** abre o formulário, informa valor, categoria e data; o painel é recalculado.
- **Exceção:** valor inválido ou data no futuro são recusados com aviso.
