// Armazenamento da demonstração online: os dados fictícios são recriados a cada visita
// e só o que o visitante digitar é guardado, no próprio navegador.
import { RAMOS } from './ramos.js';
import { inicioDemo, lancamentosDemo } from './dados-demo.js';

const CHAVE = 'bussola.demo';

export function repositorioMemoria(armazem, agora = () => new Date()) {
  let estado = { proximo: 1, lancamentos: [], ajustes: {} };
  try {
    const salvo = JSON.parse(armazem?.getItem(CHAVE));
    if (Array.isArray(salvo?.lancamentos)) estado = { ...estado, ...salvo };
  } catch {
    // Sem armazenamento ou conteúdo estragado: começa do zero.
  }

  const gravar = () => {
    try {
      armazem?.setItem(CHAVE, JSON.stringify(estado));
    } catch {
      // Navegador sem permissão para gravar: vale só nesta visita.
    }
  };

  const doRamo = (ramo) => estado.lancamentos.filter((l) => l.ramo === ramo);

  return {
    ajustes: (ramo) =>
      estado.ajustes[ramo] ?? { meta: RAMOS[ramo].meta * 100, fixo: RAMOS[ramo].fixo * 100 },
    salvarAjustes(ramo, meta, fixo) {
      estado.ajustes[ramo] = { meta, fixo };
      gravar();
    },
    listar: (ramo) => {
      const hoje = agora();
      return [...lancamentosDemo(ramo, RAMOS[ramo], inicioDemo(hoje), hoje), ...doRamo(ramo)];
    },
    recentes: (ramo) => doRamo(ramo).reverse().slice(0, 8),
    inserir(l) {
      const id = estado.proximo++;
      estado.lancamentos.push({ ...l, id });
      gravar();
      return id;
    },
    apagarManual(id) {
      const antes = estado.lancamentos.length;
      estado.lancamentos = estado.lancamentos.filter((l) => l.id !== id);
      gravar();
      return estado.lancamentos.length < antes;
    },
  };
}
