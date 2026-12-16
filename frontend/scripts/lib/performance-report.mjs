function formatMs(value) {
  return value == null ? "—" : `${Number(value).toFixed(1)} ms`;
}

function quote(value) {
  return String(value ?? "—").replaceAll("|", "\\|").replaceAll("\n", " ");
}

function arredondar(value) {
  return Math.round(value * 10) / 10;
}

export function renderMarkdown(report) {
  const lines = [
    "# Diagnóstico de performance do Pró-Estudo",
    "",
    `Gerado em: ${report.generated_at}`,
    "",
    "## Visitas",
    "",
    "| Página | Visita | Caminho final | Até dados renderizados | Duração da navegação | Requisições API | Duplicadas | Erro |",
    "|---|---:|---|---:|---:|---:|---:|---|",
  ];
  for (const visit of report.page_visits) {
    lines.push(`| ${quote(visit.page)} | ${visit.index} | ${quote(visit.final_path)} | ${formatMs(visit.data_ready_ms)} | ${formatMs(visit.elapsed_ms)} | ${visit.requests.length} | ${visit.duplicate_requests.length} | ${quote(visit.error)} |`);
  }

  lines.push("", "## Primeira visita e revisita", "", "| Página | Primeira visita | Revisita | Diferença (revisita − primeira) |", "|---|---:|---:|---:|");
  const pages = [...new Set(report.page_visits.map((visit) => visit.page))];
  for (const page of pages) {
    const visits = report.page_visits.filter((visit) => visit.page === page);
    if (visits.length < 2) continue;
    const first = visits[0].data_ready_ms;
    const later = visits[1].data_ready_ms;
    const delta = first == null || later == null ? null : arredondar(later - first);
    lines.push(`| ${quote(page)} | ${formatMs(first)} | ${formatMs(later)} | ${formatMs(delta)} |`);
  }

  lines.push("", "## Requisições e correlação", "", "| Página/visita | Método | Rota normalizada | Status | X-Request-Id | Início (ms) | Browser | TTFB | Bytes browser | Erro rede | Backend total | Bytes backend | Pré-auth | Auth | Membro | Auditoria | Pós-auth | Handler | Initiator |", "|---|---|---|---:|---|---:|---:|---:|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---|");
  for (const correlation of report.correlations) {
    const backend = correlation.backend;
    lines.push(`| ${quote(`${correlation.page} #${correlation.visit ?? "sessão"}`)} | ${quote(correlation.method)} | ${quote(correlation.route)} | ${correlation.status ?? "falha"} | ${quote(correlation.request_id)} | ${formatMs(correlation.browser_start_ms)} | ${formatMs(correlation.browser_duration_ms)} | ${formatMs(correlation.browser_ttfb_ms)} | ${correlation.browser_response_bytes ?? "—"} | ${correlation.network_error ? "sim" : "não"} | ${formatMs(backend?.total_ms)} | ${backend?.response_bytes ?? "—"} | ${formatMs(backend?.pre_auth_ms)} | ${formatMs(backend?.auth_user_ms)} | ${formatMs(backend?.member_lookup_ms)} | ${formatMs(backend?.audit_ms)} | ${formatMs(backend?.post_auth_pipeline_ms)} | ${formatMs(backend?.handler_ms)} | ${quote(correlation.initiator)} |`);
  }

  lines.push("", "## Chamadas ao Supabase", "", "| Página/visita | Rota API | Operação | Recurso | Status | Duração até headers |", "|---|---|---|---|---:|---:|");
  for (const correlation of report.correlations) {
    for (const call of correlation.backend?.supabase_calls ?? []) {
      lines.push(`| ${quote(`${correlation.page} #${correlation.visit ?? "sessão"}`)} | ${quote(correlation.route)} | ${quote(call.operation)} | ${quote(call.resource)} | ${quote(call.status)} | ${formatMs(call.duration_ms)} |`);
    }
  }

  lines.push("", "## Concorrência e duplicações", "");
  for (const visit of report.page_visits) {
    lines.push(`### ${quote(visit.page)} — visita ${visit.index}`, "");
    if (!visit.request_relations.length) lines.push("Nenhuma relação entre chamadas API observada.", "");
    else {
      lines.push("| Primeira rota | Segunda rota | Relação | Intervalo |", "|---|---|---|---:|");
      for (const relation of visit.request_relations) lines.push(`| ${quote(relation.first)} | ${quote(relation.second)} | ${relation.relation} | ${formatMs(relation.gap_ms)} |`);
      lines.push("");
    }
    if (visit.duplicate_requests.length) {
      lines.push("Requisições exatamente repetidas nesta visita (query considerada apenas em memória; nunca exportada):", "");
      for (const duplicate of visit.duplicate_requests) lines.push(`- ${duplicate.count} chamadas para ${quote(duplicate.route)}${duplicate.request_ids.length ? `; IDs: ${duplicate.request_ids.join(", ")}` : ""}`);
      lines.push("");
    }
  }

  lines.push("## Interpretação e limitações", "", ...(report.measurement_notes ?? []).map((note) => `- ${note}`), "", "Requisições sem `X-Request-Id` não foram correlacionadas com logs do Express. Eventos de backend sem UUID correspondente no navegador (por exemplo, health checks) não entram na tabela de correlação.", "");
  lines.push("## Evidências automáticas", "");
  if (!(report.findings ?? []).length) lines.push("Nenhum limiar diagnóstico predefinido foi atingido. Isso não prova ausência de gargalos; revise as tabelas e o waterfall.", "");
  else {
    lines.push("Os limiares abaixo destacam evidências para investigação; não indicam uma otimização aprovada ou comprovada.", "");
    lines.push("| Prioridade | Confiança | Evidência | Interpretação |", "|---|---|---|---|");
    for (const finding of report.findings) lines.push(`| ${quote(finding.priority)} | ${quote(finding.confidence)} | ${quote(finding.evidence)} | ${quote(finding.interpretation)} |`);
    lines.push("");
  }
  return lines.join("\n");
}
