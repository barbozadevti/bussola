import { RAMOS } from './ramos.js';
import { calcularPainel, iso, deIso } from './calculo.js';

const TIPOS = ['venda', 'custo', 'despesa'];
const LIMITE = 100_000_000_00; // cem milhões de reais, em centavos

export class Erro extends Error {
  constructor(status, mensagem) {
    super(mensagem);
    this.status = status;
  }
}

function exigirRamo(ramo) {
  if (!Object.hasOwn(RAMOS, ramo)) throw new Erro(404, 'Ramo desconhecido.');
  return RAMOS[ramo];
}

function exigirCentavos(valor, campo, minimo = 1) {
  if (!Number.isInteger(valor) || valor < minimo || valor > LIMITE) {
    throw new Erro(400, `${campo}: informe um valor válido.`);
  }
  return valor;
}

export function criarApi(repo, agora = () => new Date()) {
  return {
    ramos() {
      return Object.entries(RAMOS).map(([id, r]) => ({ id, rotulo: r.rotulo, nome: r.nome }));
    },

    painel(ramo) {
      const modelo = exigirRamo(ramo);
      const config = { ...modelo, ...repo.ajustes(ramo) };
      const lancamentos = repo.listar(ramo);
      const recentes = repo.recentes(ramo);
      return {
        ...calcularPainel({ lancamentos, config, hoje: agora() }),
        ramo,
        nome: modelo.nome,
        rotulos: { venda: modelo.venda, custo: modelo.custo },
        categorias: { venda: modelo.categoriasVenda, custo: modelo.categoriasCusto, despesa: ['Manutenção', 'Impostos', 'Imprevisto'] },
        recentes,
      };
    },

    lancar(corpo) {
      const { ramo, tipo, categoria, valor, data = iso(agora()), descricao = '' } = corpo ?? {};
      exigirRamo(ramo);
      if (!TIPOS.includes(tipo)) throw new Erro(400, 'Tipo inválido.');
      if (typeof categoria !== 'string' || !categoria.trim() || categoria.length > 40) {
        throw new Erro(400, 'Categoria obrigatória (até 40 letras).');
      }
      if (typeof descricao !== 'string' || descricao.length > 120) {
        throw new Erro(400, 'Descrição longa demais.');
      }
      if (typeof data !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data) || iso(deIso(data)) !== data) {
        throw new Erro(400, 'Data inválida.');
      }
      if (data > iso(agora())) throw new Erro(400, 'Não é possível lançar no futuro.');
      const id = repo.inserir({
        ramo,
        data,
        tipo,
        categoria: categoria.trim(),
        valor: exigirCentavos(valor, 'Valor'),
        descricao: descricao.trim(),
      });
      return { id };
    },

    apagar(id) {
      // Só lançamentos feitos à mão; os dados de demonstração ficam.
      if (!repo.apagarManual(id)) throw new Erro(404, 'Lançamento não encontrado.');
      return { ok: true };
    },

    ajustar(ramo, corpo) {
      exigirRamo(ramo);
      const meta = exigirCentavos(corpo?.meta, 'Meta');
      const fixo = exigirCentavos(corpo?.fixo, 'Custo fixo', 0);
      repo.salvarAjustes(ramo, meta, fixo);
      return { meta, fixo };
    },
  };
}
