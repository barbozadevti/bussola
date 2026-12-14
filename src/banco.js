import { DatabaseSync } from 'node:sqlite';
import { RAMOS } from './ramos.js';
import { iso, deIso } from './calculo.js';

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

// Preenche dados fictícios dos últimos 6 meses até ontem.
// Ao reabrir em outro dia, completa só o intervalo que falta.
export function completarDemo(db, hoje) {
  const ontem = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 1);
  const inserir = db.prepare(
    `INSERT INTO lancamentos (ramo, data, tipo, categoria, valor, origem) VALUES (?, ?, ?, ?, ?, 'demo')`,
  );

  db.exec('BEGIN');
  try {
    for (const [chave, r] of Object.entries(RAMOS)) {
      db.prepare('INSERT OR IGNORE INTO ajustes (ramo, meta, fixo) VALUES (?, ?, ?)')
        .run(chave, r.meta * 100, r.fixo * 100);
      const { demo_ate: ate } = db.prepare('SELECT demo_ate FROM ajustes WHERE ramo = ?').get(chave);

      const inicio = ate
        ? new Date(deIso(ate).getTime() + 36 * 3600 * 1000)
        : new Date(hoje.getFullYear(), hoje.getMonth() - 6, 1);
      inicio.setHours(0, 0, 0, 0);

      for (let d = inicio; d <= ontem; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
        if (!r.abre.includes(d.getDay())) continue;
        const data = iso(d);
        const acaso = sorteio(chave + data);
        const dia = r.vendaMedia * r.pesoDia[d.getDay()] * (0.86 + acaso() * 0.26);
        const partes = [0.4, 0.27, 0.2, 0.13];
        r.categoriasVenda.forEach((c, i) => {
          inserir.run(chave, data, 'venda', c, Math.round(dia * partes[i] * 100));
        });
        const custo = dia * r.custoSobreVenda * (0.93 + acaso() * 0.14);
        r.categoriasCusto.forEach((c, i) => {
          inserir.run(chave, data, 'custo', c, Math.round(custo * partes[i] * 100));
        });
      }
      db.prepare('UPDATE ajustes SET demo_ate = ? WHERE ramo = ?').run(iso(ontem), chave);
    }
    db.exec('COMMIT');
  } catch (erro) {
    db.exec('ROLLBACK');
    throw erro;
  }
}
