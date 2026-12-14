# Bússola

Painel de decisão para pequenos negócios: em 10 segundos o dono sabe se o mês vai bem e o que fazer hoje.

**[▶ Testar a demonstração online](https://barbozadevti.github.io/bussola/)** (dados fictícios, nada para instalar)

![Tela da Bússola](docs/tela.png)

## O que faz
- Diagnóstico em linguagem direta, com até três ações sugeridas
- Nota de saúde do mês e semáforos de meta, margem e ponto de equilíbrio
- Gráfico do realizado, da projeção e da meta
- Simulador "E se?" para preço, quantidade e custos
- Melhor dia da semana e destino do dinheiro
- Três modelos prontos: padaria, clínica e oficina
- Relatório em PDF, comandos com `Ctrl+K`, tema claro e escuro, versão para celular

## Como rodar
Precisa do Node.js 22.13 ou mais novo. Não há dependências para instalar.

```bash
npm start
```

Abra http://localhost:5340. No Windows, o arquivo `Abrir Bussola.cmd` faz as duas coisas.

```bash
npm test
```

A demonstração online é montada com `npm run demo` e publicada no GitHub Pages a cada envio, depois dos testes. Nela as mesmas regras rodam no navegador e os lançamentos ficam em `localStorage`.

## Como é feito
| Camada | Tecnologia |
|---|---|
| Backend | Node.js (`node:http`) |
| Banco | SQLite (`node:sqlite`) |
| Frontend | HTML, CSS, JavaScript e SVG |
| Testes | `node:test` |

```
src/     regras de cálculo, armazenamento, API e servidor
scripts/ montagem da demonstração online
public/  tela, gráfico e simulador
test/    testes das regras e da API
docs/    Lean Inception, requisitos e casos de uso
```

Os dados de demonstração são fictícios e ficam apenas no computador.
