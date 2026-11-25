import { api } from "../lib/api";

/**
 * Listas de apoio (temas, intervenções, materiais, polos, cursos, formas de ingresso, canais).
 * Vêm do banco, por isso um tema novo cadastrado lá aparece aqui sem mudar o código.
 * Guarda a resposta por 1 minuto para não repetir a chamada em cada tela.
 */
let guardado = null;

export function carregarCatalogos() {
  if (!guardado || Date.now() - guardado.em > 60_000) {
    const promessa = api.get("/catalogos");
    guardado = { em: Date.now(), promessa };
    promessa.catch(() => {
      guardado = null;
    });
  }
  return guardado.promessa;
}
