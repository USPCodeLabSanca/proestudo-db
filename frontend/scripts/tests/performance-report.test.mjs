import { test } from "node:test";
import assert from "node:assert/strict";
import { renderMarkdown } from "../lib/performance-report.mjs";

test("renderiza correlações no formato plano que o relatório JSON grava", () => {
  const markdown = renderMarkdown({
    generated_at: "2026-12-15T12:00:00.000Z",
    page_visits: [{
      page: "Alunos",
      index: 1,
      final_path: "/alunos",
      data_ready_ms: 1200,
      elapsed_ms: 1201,
      requests: [{}],
      duplicate_requests: [],
      request_relations: [],
      error: null,
    }],
    correlations: [{
      page: "Alunos",
      visit: 1,
      method: "GET",
      route: "/api/v1/alunos",
      request_id: "request-uuid",
      status: 200,
      browser_start_ms: 100,
      browser_duration_ms: 400,
      browser_ttfb_ms: 250,
      browser_response_bytes: 512,
      network_error: false,
      initiator: "script",
      backend: {
        pre_auth_ms: 1,
        auth_user_ms: 40,
        member_lookup_ms: 30,
        audit_ms: 20,
        post_auth_pipeline_ms: 300,
        handler_ms: 280,
        total_ms: 370,
        response_bytes: 500,
        supabase_calls: [{ operation: "SELECT", resource: "rest.aluno", status: 200, duration_ms: 100 }],
      },
    }],
    measurement_notes: [],
    findings: [],
  });

  assert.match(markdown, /Alunos #1/);
  assert.match(markdown, /\/api\/v1\/alunos/);
  assert.match(markdown, /rest\.aluno/);
  assert.match(markdown, /request-uuid/);
});

test("renderiza visita incompleta sem misturá-la a outra página", () => {
  const markdown = renderMarkdown({
    generated_at: "2026-12-15T12:00:00.000Z",
    page_visits: [{
      page: "Detalhes do aluno",
      index: 1,
      final_path: null,
      data_ready_ms: null,
      elapsed_ms: 200,
      requests: [],
      duplicate_requests: [],
      request_relations: [],
      error: "timeout",
    }],
    correlations: [],
    measurement_notes: [],
    findings: [],
  });

  assert.match(markdown, /Detalhes do aluno/);
  assert.match(markdown, /timeout/);
  assert.match(markdown, /Nenhum limiar diagnóstico/);
});
