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

export function criarApi(db, agora = () => new Date()) {
  const ajustes = (ramo) => db.prepare('SELECT meta, fixo FROM ajustes WHERE ramo = ?').get(ramo);

  return {
    ramos() {
      return Object.entries(RAMOS).map(([id, r]) => ({ id, rotulo: r.rotulo, nome: r.nome }));
    },

    painel(ramo) {
      const modelo = exigirRamo(ramo);
      const a = ajustes(ramo);
      const config = { ...modelo, meta: a.meta, fixo: a.fixo };
      const lancamentos = db
        .prepare('SELECT data, tipo, categoria, valor FROM lancamentos WHERE ramo = ?')
        .all(ramo);
      const recentes = db
        .prepare(
          `SELECT id, data, tipo, categoria, valor, descricao FROM lancamentos
           WHERE ramo = ? AND origem = 'manual' ORDER BY id DESC LIMIT 8`,
        )
        .all(ramo);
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
      const r = db
        .prepare('INSERT INTO lancamentos (ramo, data, tipo, categoria, valor, descricao) VALUES (?, ?, ?, ?, ?, ?)')
        .run(ramo, data, tipo, categoria.trim(), exigirCentavos(valor, 'Valor'), descricao.trim());
      return { id: Number(r.lastInsertRowid) };
    },

    apagar(id) {
      // Só lançamentos feitos à mão; os dados de demonstração ficam.
      const r = db.prepare(`DELETE FROM lancamentos WHERE id = ? AND origem = 'manual'`).run(id);
      if (!r.changes) throw new Erro(404, 'Lançamento não encontrado.');
      return { ok: true };
    },

    ajustar(ramo, corpo) {
      exigirRamo(ramo);
      const meta = exigirCentavos(corpo?.meta, 'Meta');
      const fixo = exigirCentavos(corpo?.fixo, 'Custo fixo', 0);
      db.prepare('UPDATE ajustes SET meta = ?, fixo = ? WHERE ramo = ?').run(meta, fixo, ramo);
      return { meta, fixo };
    },
  };
}
