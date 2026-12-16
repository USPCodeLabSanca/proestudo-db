import { randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";

const arredondar = (valor) => Math.round(valor * 10) / 10;

export function registrarDuracao(req, etapa, inicio) {
  const metricas = req.performanceMetrics;
  if (!metricas || inicio == null) return;
  const duracao = Math.max(0, performance.now() - inicio);
  metricas[etapa] = arredondar((metricas[etapa] ?? 0) + duracao);
}

export async function medirEtapa(req, etapa, operacao) {
  if (!req.performanceMetrics) return operacao();
  const inicio = performance.now();
  try {
    return await operacao();
  } finally {
    registrarDuracao(req, etapa, inicio);
  }
}

export function registrarChamadaSupabase(req, chamada) {
  req.performanceMetrics?.supabaseCalls.push(chamada);
}

function rotaNormalizada(req) {
  const caminho = req.route?.path;
  if (typeof caminho !== "string") {
    if (req.path === "/health") return "/health";
    if (req.path === "/api/public-config") return "/api/public-config";
    if (req.path.startsWith("/api/v1/")) return "/api/v1/[rota-nao-resolvida]";
    return "[rota-nao-resolvida]";
  }

  const base = req.baseUrl || "";
  const rota = caminho.startsWith("/") ? caminho : `/${caminho}`;
  return `${base}${rota}`.replace(/\/{2,}/g, "/").replace(/\/+$/, "") || "/";
}

/**
 * Instrumentação diagnóstica temporária, sem registrar URL completa, headers,
 * parâmetros, corpo, identidade, IP nem conteúdo de resposta.
 */
export function instrumentarRequisicao(req, res, next) {
  if (process.env.NODE_ENV === "production") return next();

  const inicio = performance.now();
  const metricas = {
    request_id: randomUUID(),
    inicio,
    supabaseCalls: [],
  };
  req.performanceMetrics = metricas;
  res.setHeader("X-Request-Id", metricas.request_id);

  let registrada = false;
  const registrarFinal = (aborted = false) => {
    if (registrada) return;
    registrada = true;

    const totalMs = Math.max(0, performance.now() - inicio);
    const postAuthMs = metricas.post_auth_inicio == null
      ? null
      : Math.max(0, performance.now() - metricas.post_auth_inicio);
    const handlerMs = postAuthMs == null
      ? null
      : Math.max(0, postAuthMs - (metricas.audit_ms ?? 0));
    const contentLength = res.getHeader("Content-Length");
    const responseBytes = aborted
      ? null
      : req.method === "HEAD" || res.statusCode === 204 || res.statusCode === 304
        ? 0
        : contentLength == null ? null : Number(contentLength);

    const evento = {
      event: aborted ? "request_aborted" : "request_finished",
      request_id: metricas.request_id,
      method: req.method,
      route: rotaNormalizada(req),
      status: res.statusCode,
      pre_auth_ms: metricas.pre_auth_ms ?? null,
      auth_user_ms: metricas.auth_user_ms ?? null,
      member_lookup_ms: metricas.member_lookup_ms ?? null,
      audit_ms: metricas.audit_ms ?? null,
      post_auth_pipeline_ms: postAuthMs == null ? null : arredondar(postAuthMs),
      handler_ms: handlerMs == null ? null : arredondar(handlerMs),
      total_ms: arredondar(totalMs),
      response_bytes: Number.isFinite(responseBytes) ? responseBytes : null,
      supabase_calls: metricas.supabaseCalls,
    };
    console.info(JSON.stringify(evento));
  };

  res.once("finish", () => registrarFinal(false));
  res.once("close", () => {
    if (!res.writableFinished) registrarFinal(true);
  });
  next();
}

export function iniciarPosAutenticacao(req) {
  if (!req.performanceMetrics) return;
  req.performanceMetrics.post_auth_inicio = performance.now();
}

export function iniciarAutenticacao(req) {
  const metricas = req.performanceMetrics;
  if (metricas) metricas.pre_auth_ms = arredondar(performance.now() - metricas.inicio);
}
