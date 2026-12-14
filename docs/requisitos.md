# Requisitos

## Funcionais
| Código | Requisito |
|---|---|
| RF01 | Registrar venda, custo ou despesa extra, com data e categoria |
| RF02 | Apagar um lançamento feito pelo usuário |
| RF03 | Projetar vendas, custos e lucro até o fim do mês |
| RF04 | Calcular margem e ponto de equilíbrio |
| RF05 | Sinalizar meta, margem e equilíbrio em verde, amarelo ou vermelho |
| RF06 | Escrever um diagnóstico com ações sugeridas |
| RF07 | Simular preço, quantidade, custo e custo fixo |
| RF08 | Ajustar a meta e o custo fixo |
| RF09 | Alternar entre modelos de ramo |
| RF10 | Gerar relatório para impressão ou PDF |

## Não funcionais
| Código | Requisito |
|---|---|
| RNF01 | Funcionar sem internet e sem instalar bibliotecas |
| RNF02 | Adaptar-se ao celular e ao computador |
| RNF03 | Aceitar conexões apenas do próprio computador |
| RNF04 | Guardar dinheiro em centavos inteiros |

## Regras de negócio
- A média diária usa somente os dias já encerrados.
- O dia de hoje vale, no mínimo, um dia médio: vender hoje nunca piora a previsão.
- Só contam os dias em que o negócio abre.
- Ponto de equilíbrio = (custo fixo + despesas) ÷ (1 − custo sobre venda).
- Nota do mês: meta (40), margem (40) e equilíbrio (20).
