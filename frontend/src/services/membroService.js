import { api } from "../lib/api";

export function buscarMeuPerfil() { return api.get("/me"); }
export function listarAtendentes() { return api.get("/equipe/atendentes"); }

// Gestão da equipe (somente administração)
export function listarEquipeCompleta({ arquivados = false } = {}) { return api.get("/equipe", { arquivados: arquivados ? "true" : "false" }); }
export function criarMembro(d) { return api.post("/equipe", d); }
export function atualizarMembro(id, d) { return api.patch(`/equipe/${id}`, d); }
/** Exclui se não tiver registros; senão arquiva. → { resultado: "excluido" | "arquivado" } */
export function excluirMembro(id) { return api.delete(`/equipe/${id}`); }
