import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { abrirBanco, completarDemo, repositorioSqlite } from './banco.js';
import { criarApi, Erro } from './api.js';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLICO = join(RAIZ, 'public');
const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
};

const CABECALHOS = {
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
};

function responder(res, status, corpo, tipo = 'application/json; charset=utf-8') {
  res.writeHead(status, { ...CABECALHOS, 'Content-Type': tipo });
  res.end(tipo.startsWith('application/json') ? JSON.stringify(corpo) : corpo);
}

async function lerJson(req) {
  if (!String(req.headers['content-type']).startsWith('application/json')) {
    throw new Erro(415, 'Envie JSON.');
  }
  let texto = '';
  for await (const parte of req) {
    texto += parte;
    if (texto.length > 10_000) throw new Erro(413, 'Pedido grande demais.');
  }
  try {
    return JSON.parse(texto);
  } catch {
    throw new Erro(400, 'JSON inválido.');
  }
}

export function criarServidor(db, agora = () => new Date()) {
  const api = criarApi(repositorioSqlite(db), agora);

  return createServer(async (req, res) => {
    try {
      // O sistema é local: recusa nomes de host de fora (DNS rebinding).
      const host = String(req.headers.host).replace(/:\d+$/, '');
      if (!['localhost', '127.0.0.1'].includes(host)) throw new Erro(403, 'Acesso só local.');

      const { pathname, searchParams } = new URL(req.url, 'http://localhost');
      const m = req.method;

      if (pathname.startsWith('/api/')) {
        completarDemo(db, agora());
        if (m === 'GET' && pathname === '/api/ramos') return responder(res, 200, api.ramos());
        if (m === 'GET' && pathname === '/api/painel') {
          return responder(res, 200, api.painel(searchParams.get('ramo') ?? 'padaria'));
        }
        if (m === 'POST' && pathname === '/api/lancamentos') {
          return responder(res, 201, api.lancar(await lerJson(req)));
        }
        const apagar = pathname.match(/^\/api\/lancamentos\/(\d+)$/);
        if (m === 'DELETE' && apagar) {
          // Exigir JSON impede que outro site dispare a exclusão.
          await lerJson(req);
          return responder(res, 200, api.apagar(Number(apagar[1])));
        }
        const ajuste = pathname.match(/^\/api\/ajustes\/([a-z]+)$/);
        if (m === 'PUT' && ajuste) return responder(res, 200, api.ajustar(ajuste[1], await lerJson(req)));
        throw new Erro(404, 'Rota não encontrada.');
      }

      if (m !== 'GET') throw new Erro(405, 'Método não permitido.');
      const arquivo = normalize(join(PUBLICO, pathname === '/' ? 'index.html' : pathname));
      if (!arquivo.startsWith(PUBLICO + sep)) throw new Erro(404, 'Não encontrado.');
      const conteudo = await readFile(arquivo).catch(() => {
        throw new Erro(404, 'Não encontrado.');
      });
      responder(res, 200, conteudo, TIPOS[extname(arquivo)] ?? 'application/octet-stream');
    } catch (erro) {
      if (!erro.status) console.error(erro);
      responder(res, erro.status ?? 500, { erro: erro.status ? erro.message : 'Erro interno.' });
    }
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  mkdirSync(join(RAIZ, 'dados'), { recursive: true });
  const db = abrirBanco(join(RAIZ, 'dados', 'bussola.db'));
  const porta = Number(process.env.PORT) || 5340;
  criarServidor(db).listen(porta, '127.0.0.1', () => {
    console.log(`Bússola no ar em http://localhost:${porta}`);
  });
}
