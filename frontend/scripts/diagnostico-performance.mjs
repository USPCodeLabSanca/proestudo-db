import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { createInterface } from "node:readline";
import { randomUUID } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { performance } from "node:perf_hooks";
import { chromium } from "playwright";
import { renderMarkdown } from "./lib/performance-report.mjs";

process.umask(0o077);

const scriptDir = dirname(fileURLToPath(import.meta.url));
const frontendDir = resolve(scriptDir, "..");
const repoDir = resolve(frontendDir, "..");
const backendDir = resolve(repoDir, "backend");
const artifactDir = resolve(repoDir, ".performance-diagnostic");
const profileDir = resolve(artifactDir, "chromium-profile");
const reportsDir = resolve(artifactDir, "reports");
const frontendPort = 5173;
const backendPort = 3333;
const frontendUrl = `http://127.0.0.1:${frontendPort}`;
const bootTimeoutMs = 10 * 60_000;
const requestTimeoutMs = 60_000;
const quietWindowMs = 400;

mkdirSync(profileDir, { recursive: true, mode: 0o700 });
mkdirSync(reportsDir, { recursive: true, mode: 0o700 });
chmodSync(artifactDir, 0o700);
chmodSync(profileDir, 0o700);
chmodSync(reportsDir, 0o700);

function isPortFree(port) {
  return new Promise((resolvePromise, rejectPromise) => {
    const server = createServer();
    server.once("error", (error) => {
      if (error.code === "EADDRINUSE") resolvePromise(false);
      else rejectPromise(error);
    });
    server.listen(port, "127.0.0.1", () => server.close(() => resolvePromise(true)));
  });
}

async function assertPortFree(port, label) {
  if (!(await isPortFree(port))) {
    throw new Error(`A porta ${port} (${label}) já está ocupada. Encerre o servidor existente antes de iniciar o diagnóstico.`);
  }
}

async function esperarHttp(url, child, label) {
  const limite = Date.now() + bootTimeoutMs;
  while (Date.now() < limite) {
    if (child.exitCode !== null) throw new Error(`O processo ${label} encerrou antes de ficar pronto.`);
    try {
      const resposta = await fetch(url, { signal: AbortSignal.timeout(1500) });
      if (resposta.ok) return;
    } catch {
      // Aguarda o servidor inicializar; o erro não contém nem registra dados da aplicação.
    }
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 250));
  }
  throw new Error(`O processo ${label} não respondeu dentro do prazo.`);
}

function iniciarBackend(backendLogs) {
  const child = spawn(process.execPath, ["src/server.js"], {
    cwd: backendDir,
    env: { ...process.env, NODE_ENV: "development", PORT: String(backendPort), OUTBOX_DATABASE_URL: "" },
    stdio: ["ignore", "pipe", "ignore"],
  });
  const lines = createInterface({ input: child.stdout });
  lines.on("line", (line) => {
    if (!line.startsWith("{")) return;
    try {
      const evento = JSON.parse(line);
      if (evento.event === "request_finished" || evento.event === "request_aborted") {
        backendLogs.push(evento);
      }
    } catch {
      // Somente eventos JSON válidos de diagnóstico são mantidos.
    }
  });
  return child;
}

function iniciarFrontend() {
  const viteCli = resolve(frontendDir, "node_modules/vite/bin/vite.js");
  return spawn(process.execPath, [viteCli, "--host", "127.0.0.1", "--strictPort"], {
    cwd: frontendDir,
    env: process.env,
    stdio: "ignore",
  });
}

function browserExecutable() {
  const candidates = [
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
  ].filter(Boolean);
  return candidates.find((candidate) => existsSync(candidate));
}

function normalizeRoute(rawUrl) {
  const pathname = new URL(rawUrl).pathname.replace(/\/{2,}/g, "/");
  const knownDynamic = [
    [/^\/api\/v1\/alunos\/[^/]+\/resumo$/, "/api/v1/alunos/:id/resumo"],
    [/^\/api\/v1\/alunos\/[^/]+$/, "/api/v1/alunos/:id"],
    [/^\/api\/v1\/atendimentos\/[^/]+$/, "/api/v1/atendimentos/:id"],
    [/^\/api\/v1\/atendimentos\/[^/]+\/editar$/, "/api/v1/atendimentos/:id/editar"],
    [/^\/api\/v1\/equipe\/[^/]+$/, "/api/v1/equipe/:id"],
    [/^\/api\/v1\/acompanhamentos\/[^/]+(?:\/.*)?$/, "/api/v1/acompanhamentos/:id"],
    [/^\/api\/v1\/solicitacoes\/[^/]+(?:\/.*)?$/, "/api/v1/solicitacoes/:id"],
  ];
  for (const [pattern, replacement] of knownDynamic) {
    if (pattern.test(pathname)) return replacement;
  }
  return pathname
    .replace(/\/[0-9a-f]{8}-[0-9a-f-]{27,}$/i, "/:id")
    .replace(/\/(\d+)(?=\/|$)/g, "/:id");
}

function getPagePath(page) {
  try {
    return new URL(page.url()).pathname;
  } catch {
    return "";
  }
}

function redactMetrics(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.round(value * 10) / 10;
}

function wait(ms) {
  return new Promise((resolvePromise) => setTimeout(resolvePromise, ms));
}

const backendLogs = [];
const browserRequests = [];
const visitResults = [];
const requestRecords = new WeakMap();
const recordFingerprints = new WeakMap();
let activeVisit = null;
let runStartedAt = performance.now();
let authExpired = false;
let shutdownRequested = false;
let cleanupPromise = null;
let runReportDir = null;
let reportInProgressFile = null;
let backendProcess;
let frontendProcess;
let browserContext;

function nowMs() {
  return performance.now() - runStartedAt;
}

function createRunArtifactDirectory() {
  const timestamp = new Date().toISOString().replaceAll(":", "-").replaceAll(".", "-");
  runReportDir = resolve(reportsDir, `run-${timestamp}-${randomUUID()}`);
  mkdirSync(runReportDir, { recursive: true, mode: 0o700 });
  chmodSync(runReportDir, 0o700);
  reportInProgressFile = resolve(runReportDir, ".in-progress");
  writeFileSync(reportInProgressFile, "Coleta iniciada; ausência de report.json e report.md indica execução incompleta.\n", { mode: 0o600 });
}

function isApiRequest(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.origin === frontendUrl && parsed.pathname.startsWith("/api/v1/");
  } catch {
    return false;
  }
}

function attachRequestCapture(page, cdp) {
  const initiators = new Map();
  const fingerprint = (method, rawUrl) => `${method}\u0000${rawUrl}`;

  cdp.on("Network.requestWillBeSent", (event) => {
    if (!isApiRequest(event.request.url)) return;
    const key = fingerprint(event.request.method, event.request.url);
    const queue = initiators.get(key) ?? [];
    queue.push(typeof event.initiator?.type === "string" ? event.initiator.type : null);
    initiators.set(key, queue);
  });

  page.on("request", (request) => {
    const rawUrl = request.url();
    if (!isApiRequest(rawUrl)) return;
    const key = fingerprint(request.method(), rawUrl);
    const queue = initiators.get(key) ?? [];
    const record = {
      page: activeVisit?.page ?? "session",
      visit: activeVisit?.index ?? null,
      method: request.method(),
      route: normalizeRoute(rawUrl),
      request_id: null,
      status: null,
      start_ms: redactMetrics(nowMs()),
      end_ms: null,
      duration_ms: null,
      ttfb_ms: null,
      response_bytes: null,
      initiator: queue.length ? queue.shift() : null,
      network_error: false,
    };
    if (queue.length) initiators.set(key, queue);
    else initiators.delete(key);
    requestRecords.set(request, record);
    recordFingerprints.set(record, key);
    browserRequests.push(record);
    if (activeVisit) {
      activeVisit.requests.push(record);
      activeVisit.lastActivityAt = Date.now();
      activeVisit.pending += 1;
      activeVisit.sawApi = true;
    }
  });

  page.on("response", async (response) => {
    const record = requestRecords.get(response.request());
    if (!record) return;
    record.status = response.status();
    record.request_id = await response.headerValue("x-request-id");
    const contentLength = Number(await response.headerValue("content-length"));
    if (Number.isFinite(contentLength) && contentLength >= 0) record.response_bytes = contentLength;
    try {
      const timing = response.request().timing();
      const measured = timing.responseStart - timing.requestStart;
      if (Number.isFinite(measured) && measured >= 0) record.ttfb_ms = redactMetrics(measured);
      const sizes = await response.request().sizes();
      const body = Number(sizes.responseBodySize);
      const responseHeaders = Number(sizes.responseHeadersSize);
      if (Number.isFinite(body) && body >= 0) {
        record.response_bytes = Math.round(body + (Number.isFinite(responseHeaders) && responseHeaders >= 0 ? responseHeaders : 0));
      }
    } catch {
      // O Content-Length continua como alternativa sem ler o corpo da resposta.
    }
    if (record.status === 401) authExpired = true;
    if (activeVisit && record.visit === activeVisit.index) activeVisit.lastActivityAt = Date.now();
  });

  page.on("requestfinished", (request) => {
    const record = requestRecords.get(request);
    if (!record) return;
    record.end_ms = redactMetrics(nowMs());
    record.duration_ms = redactMetrics(record.end_ms - record.start_ms);
    if (activeVisit && record.visit === activeVisit.index) {
      activeVisit.pending = Math.max(0, activeVisit.pending - 1);
      activeVisit.lastActivityAt = Date.now();
    }
  });

  page.on("requestfailed", (request) => {
    const record = requestRecords.get(request);
    if (!record) return;
    record.end_ms = redactMetrics(nowMs());
    record.duration_ms = redactMetrics(record.end_ms - record.start_ms);
    record.network_error = true;
    if (activeVisit && record.visit === activeVisit.index) {
      activeVisit.pending = Math.max(0, activeVisit.pending - 1);
      activeVisit.lastActivityAt = Date.now();
    }
  });
}

async function waitForApiAndRender(page, visit) {
  const started = Date.now();
  let sawMainHeading = false;
  while (Date.now() - started < requestTimeoutMs) {
    if (visit.processError) throw new Error(visit.processError);
    if (authExpired) throw new Error("A sessão autenticada expirou (API respondeu 401). A coleta foi interrompida.");
    const heading = await page.locator(".app-main h1").count().catch(() => 0);
    sawMainHeading ||= heading > 0;
    const quietFor = Date.now() - (visit.lastActivityAt ?? visit.startedAt);
    if (sawMainHeading && visit.pending === 0 && quietFor >= quietWindowMs) {
      await page.evaluate(() => new Promise((resolvePromise) => requestAnimationFrame(() => requestAnimationFrame(resolvePromise))));
      visit.data_ready_ms = redactMetrics(nowMs() - visit.startedAt);
      return;
    }
    await wait(50);
  }
  throw new Error(`A página ${visit.page} não concluiu a janela de requisições dentro de ${requestTimeoutMs / 1000} segundos.`);
}

async function measureVisit(page, pageName, action) {
  const visit = {
    page: pageName,
    index: visitResults.filter((item) => item.page === pageName).length + 1,
    startedAt: Date.now(),
    startMs: redactMetrics(nowMs()),
    lastActivityAt: Date.now(),
    pending: 0,
    sawApi: false,
    processError: null,
    requests: [],
    data_ready_ms: null,
    final_path: null,
    error: null,
  };
  activeVisit = visit;
  try {
    await action();
    await page.locator(".app-layout").waitFor({ state: "visible", timeout: requestTimeoutMs });
    await waitForApiAndRender(page, visit);
  } catch (error) {
    visit.error = error instanceof Error && error.name === "TimeoutError" ? "timeout" : "falha_de_navegacao_ou_renderizacao";
    console.error(`Falha na página "${pageName}"; registrando o erro e continuando com as demais páginas.`);
    if (error instanceof Error) console.error(error.stack ?? error.message);
    else console.error(error);
    if (shutdownRequested) throw error;
  } finally {
    visit.final_path = getPagePath(page).replace(/\/[0-9a-f]{8}-[0-9a-f-]{27,}$/i, "/:id");
    visit.elapsed_ms = redactMetrics(nowMs() - visit.startMs);
    visit.requests = [...visit.requests];
    visitResults.push(visit);
    activeVisit = null;
  }
  if (authExpired) throw new Error("A sessão autenticada expirou. Faça login novamente e inicie outra coleta.");
  return visit;
}

async function clickSidebar(page, label) {
  const link = page.locator(".sidebar-navigation a").filter({ hasText: label }).first();
  if (await link.count()) {
    await link.click();
    return;
  }
  if (label === "Equipe") {
    // A rota é GET; o próprio backend/frontend mantém as regras de autorização existentes.
    await page.goto(`${frontendUrl}/equipe`, { waitUntil: "domcontentloaded" });
    return;
  }
  throw new Error(`A navegação ${label} não está disponível no menu desta conta.`);
}

async function clickStudentDetail(page) {
  const rowButton = page.locator('button[aria-label^="Abrir prontuário de"]').first();
  if (!(await rowButton.count())) return false;
  await rowButton.click();
  return true;
}

async function clickNewAppointment(page) {
  const button = page.getByRole("button", { name: "Agendar atendimento" });
  if (await button.count()) {
    await button.click();
    return;
  }
  throw new Error("O atalho de agendamento não apareceu; a rota não foi aberta automaticamente.");
}

function buildCorrelations() {
  const logsById = new Map(backendLogs.filter((log) => log.request_id).map((log) => [log.request_id, log]));
  return browserRequests.map((browser) => ({ browser, backend: browser.request_id ? logsById.get(browser.request_id) ?? null : null }));
}

function relationSummary(requests) {
  const finished = requests.filter((request) => request.start_ms != null && request.end_ms != null);
  const relations = [];
  for (let i = 0; i < finished.length; i += 1) {
    for (let j = i + 1; j < finished.length; j += 1) {
      const first = finished[i];
      const second = finished[j];
      const overlap = first.start_ms < second.end_ms && second.start_ms < first.end_ms;
      if (overlap) {
        relations.push({ first: first.route, second: second.route, relation: "concorrentes" });
      } else {
        const [earlier, later] = first.end_ms <= second.start_ms ? [first, second] : [second, first];
        relations.push({
          first: earlier.route,
          second: later.route,
          relation: "sequenciais",
          gap_ms: redactMetrics(Math.max(0, later.start_ms - earlier.end_ms)),
        });
      }
    }
  }
  return relations;
}

function duplicateGroups(requests) {
  const groups = new Map();
  for (const record of requests) {
    const key = recordFingerprints.get(record);
    if (!key) continue;
    const current = groups.get(key) ?? [];
    current.push(record);
    groups.set(key, current);
  }
  return [...groups.values()]
    .filter((group) => group.length > 1)
    .map((group) => ({ route: group[0].route, count: group.length, request_ids: group.map((item) => item.request_id).filter(Boolean) }));
}

function buildFindings(report) {
  const findings = [];
  for (const item of report.correlations) {
    const backend = item.backend;
    if (!backend) continue;
    const browserWait = item.browser_ttfb_ms;
    const backendTotal = backend.total_ms;
    if (typeof backendTotal === "number" && backendTotal >= 1000) {
      findings.push({
        priority: "alto",
        confidence: "alta",
        evidence: `${item.method} ${item.route}: backend total ${backendTotal} ms (request_id ${item.request_id}).`,
        interpretation: "O tempo dentro do backend é material para esta resposta.",
      });
    }
    const slowSupabase = (backend.supabase_calls ?? []).filter((call) => typeof call.duration_ms === "number" && call.duration_ms >= 1000);
    for (const call of slowSupabase) {
      findings.push({
        priority: "alto",
        confidence: "alta para a duração da chamada; não para SQL isolado",
        evidence: `${item.method} ${item.route}: ${call.operation} ${call.resource} levou ${call.duration_ms} ms até os headers (request_id ${item.request_id}).`,
        interpretation: "A chamada Supabase teve duração alta; esta medição inclui rede e processamento do serviço.",
      });
    }
    if (typeof browserWait === "number" && typeof backendTotal === "number" && browserWait >= 1000 && backendTotal < 500) {
      findings.push({
        priority: "alto",
        confidence: "média",
        evidence: `${item.method} ${item.route}: TTFB do navegador ${browserWait} ms e total do backend ${backendTotal} ms (request_id ${item.request_id}).`,
        interpretation: "Uma parcela relevante do TTFB não aparece no tempo instrumentado pelo Express; conferir proxy, fila, rede e definição de timing do navegador.",
      });
    }
  }
  for (const visit of report.page_visits) {
    for (const duplicate of visit.duplicate_requests) {
      findings.push({
        priority: "médio",
        confidence: "alta para repetição; baixa para redundância funcional",
        evidence: `${visit.page}, visita ${visit.index}: ${duplicate.count} chamadas idênticas para ${duplicate.route}.`,
        interpretation: "Repetição comprovada nesta visita; a necessidade funcional de cada chamada ainda precisa ser avaliada.",
      });
    }
  }
  return findings;
}

function writeReports() {
  const correlations = buildCorrelations();
  const byVisit = new Map(visitResults.map((visit) => [`${visit.page}#${visit.index}`, visit]));
  for (const { browser, backend } of correlations) {
    const visit = byVisit.get(`${browser.page}#${browser.visit}`);
    if (visit) {
      const copy = visit.requests.find((item) => item.request_id === browser.request_id && item.route === browser.route && item.method === browser.method);
      if (copy) copy.backend = backend;
    }
  }
  for (const visit of visitResults) {
    visit.duplicate_requests = duplicateGroups(visit.requests);
    visit.request_relations = relationSummary(visit.requests);
    delete visit.startedAt;
    delete visit.lastActivityAt;
    delete visit.pending;
    delete visit.sawApi;
  }

  const allMatchedBackend = new Set(correlations.map(({ backend }) => backend?.request_id).filter(Boolean));
  const report = {
    generated_at: new Date().toISOString(),
    environment: "development",
    browser: "Chromium via Playwright persistent context",
    profile_path: "local ignored profile; cookie/token values are not read or exported",
    email_worker: "disabled for this run by process-only OUTBOX_DATABASE_URL= override",
    measurement_notes: [
      "Only same-origin /api/v1 requests are recorded; URLs are normalized and query strings are discarded.",
      "Request/response bodies, authorization headers, cookies, and browser storage are never read or exported.",
      "response_bytes is the numeric response size from Playwright when available, otherwise Content-Length; it is not a saved body.",
      "Browser response size may include response headers; backend response_bytes uses Content-Length when supplied, so the two byte counts are not always directly comparable.",
      "ttfb_ms is browser-side request timing; backend total_ms covers Express until response finish. These values overlap conceptually and must not be summed.",
      "Supabase fetch durations reach response headers and include network/edge work; they are not isolated SQL execution times.",
      "data_ready_ms means page heading present, relevant API activity quiet for 400 ms, and two animation frames completed; it is a repeatable proxy for rendered data, not a visual screenshot timestamp.",
      "Initiator is the Chromium DevTools Protocol initiator type where available; call stacks and source URLs are discarded.",
      "The one-second finding thresholds are screening signals only. A sequential browser timeline does not prove that the requests are functionally independent.",
    ],
    page_visits: visitResults,
    correlations: correlations.map(({ browser, backend }) => ({
      page: browser.page,
      visit: browser.visit,
      method: browser.method,
      route: browser.route,
      request_id: browser.request_id,
      browser_start_ms: browser.start_ms,
      status: browser.status,
      browser_duration_ms: browser.duration_ms,
      browser_ttfb_ms: browser.ttfb_ms,
      browser_response_bytes: browser.response_bytes,
      network_error: browser.network_error,
      backend: backend ? {
        event: backend.event,
        method: backend.method,
        route: backend.route,
        status: backend.status,
        pre_auth_ms: backend.pre_auth_ms,
        auth_user_ms: backend.auth_user_ms,
        member_lookup_ms: backend.member_lookup_ms,
        audit_ms: backend.audit_ms,
        post_auth_pipeline_ms: backend.post_auth_pipeline_ms,
        handler_ms: backend.handler_ms,
        total_ms: backend.total_ms,
        response_bytes: backend.response_bytes,
        supabase_calls: backend.supabase_calls,
      } : null,
    })),
    backend_event_count: allMatchedBackend.size,
  };
  report.findings = buildFindings(report);

  if (!runReportDir || !reportInProgressFile) throw new Error("Diretório único da coleta não foi inicializado.");
  const markdown = renderMarkdown(report);
  const jsonPath = resolve(runReportDir, "report.json");
  const markdownPath = resolve(runReportDir, "report.md");
  const jsonTemporaryPath = resolve(runReportDir, ".report.json.tmp");
  const markdownTemporaryPath = resolve(runReportDir, ".report.md.tmp");
  writeFileSync(jsonTemporaryPath, `${JSON.stringify(report, null, 2)}\n`, { mode: 0o600 });
  writeFileSync(markdownTemporaryPath, markdown, { mode: 0o600 });
  renameSync(jsonTemporaryPath, jsonPath);
  renameSync(markdownTemporaryPath, markdownPath);
  unlinkSync(reportInProgressFile);
  return { jsonPath, markdownPath, report };
}

async function run() {
  await assertPortFree(backendPort, "backend");
  await assertPortFree(frontendPort, "frontend");

  const executablePath = browserExecutable();
  if (!executablePath) throw new Error("Chromium não encontrado. Defina PLAYWRIGHT_CHROMIUM_EXECUTABLE ou instale um Chromium compatível com Playwright.");
  createRunArtifactDirectory();

  console.log("Iniciando backend em modo de diagnóstico; o worker e o envio automático de e-mails ficam desativados neste processo.");
  backendProcess = iniciarBackend(backendLogs);
  frontendProcess = iniciarFrontend();
  backendProcess.once("exit", () => { if (activeVisit) activeVisit.processError = "Backend encerrou durante a coleta."; });
  frontendProcess.once("exit", () => { if (activeVisit) activeVisit.processError = "Frontend encerrou durante a coleta."; });

  await esperarHttp(`http://127.0.0.1:${backendPort}/health`, backendProcess, "backend");
  await esperarHttp(frontendUrl, frontendProcess, "frontend");

  browserContext = await chromium.launchPersistentContext(profileDir, {
    headless: false,
    executablePath,
    viewport: { width: 1440, height: 1000 },
    args: ["--no-first-run", "--no-default-browser-check"],
  });
  const existingPages = browserContext.pages();
  const page = existingPages.find((candidate) => {
    try {
      return new URL(candidate.url()).origin === frontendUrl;
    } catch {
      return false;
    }
  }) ?? existingPages[0] ?? await browserContext.newPage();
  await Promise.all(existingPages.filter((candidate) => candidate !== page).map((candidate) => candidate.close().catch(() => {})));
  browserContext.on("page", (openedPage) => {
    if (openedPage !== page) void openedPage.close().catch(() => {});
  });
  const cdp = await browserContext.newCDPSession(page);
  await cdp.send("Network.enable");
  runStartedAt = performance.now();
  attachRequestCapture(page, cdp);

  await page.goto(frontendUrl, { waitUntil: "domcontentloaded" });
  console.log("Navegador aberto. Se aparecer a tela de login, faça o login manualmente. A senha não será lida nem salva pelo script.");
  await page.locator(".app-layout").waitFor({ state: "visible", timeout: bootTimeoutMs });
  console.log("Sessão autenticada detectada. Iniciando as navegações somente de leitura.");

  await measureVisit(page, "Visão geral", () => page.goto(`${frontendUrl}/visaogeral`, { waitUntil: "domcontentloaded" }));

  await measureVisit(page, "Alunos", () => clickSidebar(page, "Alunos"));
  const detailAvailable = await page.locator('button[aria-label^="Abrir prontuário de"]').count();
  if (detailAvailable) {
    await measureVisit(page, "Detalhes do aluno", async () => { await clickStudentDetail(page); });
  } else {
    visitResults.push({ page: "Detalhes do aluno", index: 1, final_path: null, data_ready_ms: null, elapsed_ms: null, requests: [], duplicate_requests: [], request_relations: [], error: "Nenhum registro acessível apareceu na lista para abrir sem alterar dados." });
  }

  await measureVisit(page, "Atendimentos", () => clickSidebar(page, "Atendimentos"));
  await measureVisit(page, "Novo atendimento", () => clickNewAppointment(page));
  await measureVisit(page, "Agenda", () => clickSidebar(page, "Agenda"));
  await measureVisit(page, "Relatórios", () => clickSidebar(page, "Relatórios"));

  const temEquipeNoMenu = await page.locator('.sidebar-navigation a[href="/equipe"]').count();
  await measureVisit(page, "Equipe", () => temEquipeNoMenu ? clickSidebar(page, "Equipe") : clickSidebar(page, "Equipe"));

  await measureVisit(page, "Visão geral", () => clickSidebar(page, "Visão geral"));
  await measureVisit(page, "Alunos", () => clickSidebar(page, "Alunos"));
  if (await page.locator('button[aria-label^="Abrir prontuário de"]').count()) {
    await measureVisit(page, "Detalhes do aluno", async () => { await clickStudentDetail(page); });
  }
  await measureVisit(page, "Atendimentos", () => clickSidebar(page, "Atendimentos"));
  await measureVisit(page, "Novo atendimento", () => clickNewAppointment(page));
  await measureVisit(page, "Agenda", () => clickSidebar(page, "Agenda"));
  await measureVisit(page, "Relatórios", () => clickSidebar(page, "Relatórios"));
  if (temEquipeNoMenu) await measureVisit(page, "Equipe", () => clickSidebar(page, "Equipe"));

  const { jsonPath, markdownPath, report } = writeReports();
  console.log(`Coleta concluída: ${report.correlations.length} requisições API observadas; ${report.backend_event_count} logs do backend correlacionados.`);
  console.log(`Relatório Markdown: ${markdownPath}`);
  console.log(`Relatório JSON: ${jsonPath}`);
  console.log("Os relatórios e o perfil persistente estão em .performance-diagnostic/, ignorado pelo Git.");
  if (!temEquipeNoMenu) console.log("A rota Equipe não apareceu no menu desta conta; a autorização da aplicação não foi contornada.");
  if (report.page_visits.some((visit) => visit.error)) process.exitCode = 1;
}

function encerrarFilhos() {
  if (cleanupPromise) return cleanupPromise;
  cleanupPromise = (async () => {
    if (browserContext) await browserContext.close().catch(() => {});
    const children = [frontendProcess, backendProcess].filter(Boolean);
    for (const child of children) {
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
    }
    await Promise.all(children.map((child) => new Promise((resolvePromise) => {
      let encerrado = false;
      let timer;
      const finish = () => {
        if (encerrado) return;
        encerrado = true;
        clearTimeout(timer);
        resolvePromise();
      };
      if (child.exitCode !== null || child.signalCode !== null) return resolvePromise();
      child.once("exit", finish);
      timer = setTimeout(() => {
        if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
        finish();
      }, 3000);
      timer.unref();
      if (child.exitCode !== null || child.signalCode !== null) finish();
    })));
  })();
  return cleanupPromise;
}

process.once("SIGINT", () => { shutdownRequested = true; process.exitCode = 130; void encerrarFilhos(); });
process.once("SIGTERM", () => { shutdownRequested = true; process.exitCode = 143; void encerrarFilhos(); });

run()
  .catch((error) => {
    console.error("Diagnóstico interrompido:");
    if (error instanceof Error) console.error(error.stack ?? error.message);
    else console.error(error);
    if (!shutdownRequested) process.exitCode = 1;
  })
  .finally(encerrarFilhos);
