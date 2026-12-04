import { api } from "../lib/api";

export function buscarMeuPerfil() { return api.get("/me"); }
export function listarAtendentes() { return api.get("/equipe/atendentes"); }

// Gestão da equipe (somente administração)
export function listarEquipeCompleta() { return api.get("/equipe"); }
export function criarMembro(d) { return api.post("/equipe", d); }
export function atualizarMembro(id, d) { return api.patch(`/equipe/${id}`, d); }
export function excluirMembro(id) { return api.delete(`/equipe/${id}`); }
