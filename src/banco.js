// Armazenamento em SQLite, usado quando o sistema roda no computador.
import { DatabaseSync } from 'node:sqlite';
import { RAMOS } from './ramos.js';
import { iso, deIso } from './calculo.js';
import { inicioDemo, lancamentosDemo } from './dados-demo.js';

export function abrirBanco(caminho = ':memory:') {
  const db = new DatabaseSync(caminho);
  db.exec(`
    CREATE TABLE IF NOT EXISTS lancamentos (
      id INTEGER PRIMARY KEY,
      ramo TEXT NOT NULL,
      data TEXT NOT NULL,
      tipo TEXT NOT NULL CHECK (tipo IN ('venda','custo','despesa')),
      categoria TEXT NOT NULL,
      valor INTEGER NOT NULL CHECK (valor > 0),
      descricao TEXT NOT NULL DEFAULT '',
      origem TEXT NOT NULL DEFAULT 'manual'
    );
    CREATE INDEX IF NOT EXISTS ix_lanc ON lancamentos (ramo, data);
    CREATE TABLE IF NOT EXISTS ajustes (
      ramo TEXT PRIMARY KEY,
      meta INTEGER NOT NULL,
      fixo INTEGER NOT NULL,
      demo_ate TEXT
    );
  `);
  return db;
}

// Preenche dados fictícios até ontem. Ao reabrir em outro dia, completa só o que falta.
export function completarDemo(db, hoje) {
  const ontem = iso(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 1));
  const inserir = db.prepare(
    `INSERT INTO lancamentos (ramo, data, tipo, categoria, valor, origem) VALUES (?, ?, ?, ?, ?, 'demo')`,
  );

  db.exec('BEGIN');
  try {
    for (const [chave, r] of Object.entries(RAMOS)) {
      db.prepare('INSERT OR IGNORE INTO ajustes (ramo, meta, fixo) VALUES (?, ?, ?)')
        .run(chave, r.meta * 100, r.fixo * 100);
      const { demo_ate: ate } = db.prepare('SELECT demo_ate FROM ajustes WHERE ramo = ?').get(chave);

      let inicio = inicioDemo(hoje);
      if (ate) {
        const ultimo = deIso(ate);
        inicio = new Date(ultimo.getFullYear(), ultimo.getMonth(), ultimo.getDate() + 1);
      }
      for (const l of lancamentosDemo(chave, r, inicio, hoje)) {
        inserir.run(chave, l.data, l.tipo, l.categoria, l.valor);
      }
      if (!ate || ontem > ate) {
        db.prepare('UPDATE ajustes SET demo_ate = ? WHERE ramo = ?').run(ontem, chave);
      }
    }
    db.exec('COMMIT');
  } catch (erro) {
    db.exec('ROLLBACK');
    throw erro;
  }
}

export function repositorioSqlite(db) {
  return {
    ajustes: (ramo) => db.prepare('SELECT meta, fixo FROM ajustes WHERE ramo = ?').get(ramo),
    salvarAjustes: (ramo, meta, fixo) =>
      db.prepare('UPDATE ajustes SET meta = ?, fixo = ? WHERE ramo = ?').run(meta, fixo, ramo),
    listar: (ramo) =>
      db.prepare('SELECT data, tipo, categoria, valor FROM lancamentos WHERE ramo = ?').all(ramo),
    recentes: (ramo) =>
      db
        .prepare(
          `SELECT id, data, tipo, categoria, valor, descricao FROM lancamentos
           WHERE ramo = ? AND origem = 'manual' ORDER BY id DESC LIMIT 8`,
        )
        .all(ramo),
    inserir: (l) =>
      Number(
        db
          .prepare('INSERT INTO lancamentos (ramo, data, tipo, categoria, valor, descricao) VALUES (?, ?, ?, ?, ?, ?)')
          .run(l.ramo, l.data, l.tipo, l.categoria, l.valor, l.descricao).lastInsertRowid,
      ),
    apagarManual: (id) =>
      db.prepare(`DELETE FROM lancamentos WHERE id = ? AND origem = 'manual'`).run(id).changes > 0,
  };
}
