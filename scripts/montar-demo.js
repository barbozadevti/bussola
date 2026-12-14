// Monta em dist/ a demonstração estática publicada no GitHub Pages.
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(raiz, 'dist');

await rm(dist, { recursive: true, force: true });
await cp(join(raiz, 'public'), dist, { recursive: true });
await mkdir(join(dist, 'nucleo'), { recursive: true });
for (const nome of ['api', 'calculo', 'ramos', 'dados-demo', 'repositorio-memoria']) {
  await cp(join(raiz, 'src', `${nome}.js`), join(dist, 'nucleo', `${nome}.js`));
}
await cp(join(raiz, 'src', 'demo', 'transporte.js'), join(dist, 'transporte.js'));

const pagina = join(dist, 'index.html');
let html = await readFile(pagina, 'utf8');
const trocar = (procurado, novo) => {
  if (!procurado.test(html)) throw new Error(`Trecho não encontrado: ${procurado}`);
  html = html.replace(procurado, novo);
};
trocar(
  /<meta charset="utf-8">/,
  `<meta charset="utf-8">\n  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'self' 'unsafe-inline'">`,
);
trocar(
  /<footer class="rodape">.*<\/footer>/,
  '<footer class="rodape">Demonstração com dados fictícios. O que você lançar fica só no seu navegador. <a class="link" href="https://github.com/barbozadevti/bussola">Ver o código</a></footer>',
);
await writeFile(pagina, html);
console.log('Demonstração montada em dist/');
