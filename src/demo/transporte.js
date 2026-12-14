// Demonstração online: as mesmas rotas, atendidas dentro do navegador.
import { criarApi } from './nucleo/api.js';
import { repositorioMemoria } from './nucleo/repositorio-memoria.js';

let armazem = null;
try {
  armazem = globalThis.localStorage;
} catch {
  // Armazenamento bloqueado pelo navegador.
}

const servico = criarApi(repositorioMemoria(armazem));

export async function api(caminho, metodo = 'GET', corpo) {
  const { pathname, searchParams } = new URL(caminho, 'http://demo/');
  const [, recurso, id] = pathname.split('/');
  if (recurso === 'ramos') return servico.ramos();
  if (recurso === 'painel') return servico.painel(searchParams.get('ramo'));
  if (recurso === 'ajustes') return servico.ajustar(id, corpo);
  if (recurso === 'lancamentos') {
    return metodo === 'DELETE' ? servico.apagar(Number(id)) : servico.lancar(corpo);
  }
  throw new Error('Rota não encontrada.');
}
