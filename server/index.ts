import express, { type Request, type Response, type NextFunction } from "express";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import multer from "multer";
import { WebSocketServer, type WebSocket } from "ws";
import { HOST, PORT, DIST_DIR, DATA_DIR } from "./paths.js";
import { authStatus, invalidateAuthCache } from "./claude.js";
import { attachTerminal } from "./pty.js";
import { loadRoles, listSkills, getSettings, saveSettings, getCalibration, saveCalibration } from "./council.js";
import { createRun, listRuns, loadRun, deleteRun, readOut, runFile, saveRun } from "./store.js";
import { hub, startRun, cancelRun, submitAnswers, recentActivity, markInterruptedOnBoot, setConcurrency, isActive } from "./pipeline.js";
import { buildReport, reportMarkdown } from "./report.js";
import { DEFAULT_MULTIPLIERS, DEFAULT_SPEEDUP, WORK_TYPE_LABEL, MODE_LABEL } from "./aimodel.js";

fs.mkdirSync(DATA_DIR, { recursive: true });
markInterruptedOnBoot();
authStatus(true).catch(() => {}); // warm the login status so the UI shows it instantly

const app = express();
const DEV_ORIGINS = new Set([`http://localhost:${PORT}`, `http://127.0.0.1:${PORT}`, "http://localhost:5173", "http://127.0.0.1:5173"]);
const okHost = (h?: string) => !!h && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(h);

// Local-only guard: blocks DNS-rebinding and cross-site requests from other web pages.
app.use((req: Request, res: Response, next: NextFunction) => {
  if (!okHost(req.headers.host)) return res.status(403).json({ error: "forbidden host" });
  const origin = req.headers.origin;
  if (origin && !DEV_ORIGINS.has(origin)) return res.status(403).json({ error: "forbidden origin" });
  next();
});
app.use(express.json({ limit: "2mb" }));
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 40 * 1024 * 1024, files: 20 } });

const wrap = (fn: (req: Request, res: Response) => any) => (req: Request, res: Response) =>
  Promise.resolve(fn(req, res)).catch((e) => res.status(500).json({ error: String(e?.message ?? e) }));

app.get("/api/health", (_req, res) => res.json({ ok: true }));
app.get("/api/auth", wrap(async (req, res) => res.json(await authStatus(req.query.refresh === "1"))));

app.get("/api/council", wrap(async (_req, res) => {
  const settings = getSettings();
  res.json({ roles: loadRoles().map((r) => ({ ...r, override: settings.roleOverrides[r.name] ?? null })), skills: listSkills() });
}));
app.get("/api/settings", (_req, res) => res.json(getSettings()));
app.get("/api/ai-model", (_req, res) => res.json({ defaults: DEFAULT_MULTIPLIERS, speedups: DEFAULT_SPEEDUP, labels: WORK_TYPE_LABEL, modes: MODE_LABEL }));
app.put("/api/settings", wrap(async (req, res) => {
  const s = saveSettings(req.body ?? {});
  setConcurrency(s.concurrency);
  res.json(s);
}));
app.get("/api/calibration", (_req, res) => res.json(getCalibration()));
app.put("/api/calibration", wrap(async (req, res) => res.json(saveCalibration(Array.isArray(req.body) ? req.body : []))));

app.get("/api/runs", (_req, res) => res.json(listRuns().map((r) => ({ ...r, active: isActive(r.id) }))));
app.post("/api/runs", upload.array("files"), wrap(async (req, res) => {
  const status = await authStatus();
  if (!status.loggedIn) return res.status(409).json({ error: "Claude Code is not signed in" });
  const files = ((req.files as Express.Multer.File[]) ?? []).map((f) => ({ originalname: f.originalname, buffer: f.buffer, size: f.size }));
  const notes = String(req.body.notes ?? "");
  if (!files.length && !notes.trim()) return res.status(400).json({ error: "Add a scope document or some notes" });
  const forced = String(req.body.specialists ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const run = await createRun({ title: String(req.body.title ?? ""), mode: req.body.mode === "quick" ? "quick" : "full", notes, files, forcedSpecialists: forced });
  startRun(run.id);
  res.json(run);
}));
app.get("/api/runs/:id", wrap(async (req, res) => {
  const run = loadRun(String(req.params.id));
  if (!run) return res.status(404).json({ error: "not found" });
  res.json({ run: { ...run, active: isActive(run.id) }, intake: readOut(run.id, "intake"), activity: recentActivity(run.id) });
}));
app.get("/api/runs/:id/out/:name", wrap(async (req, res) => {
  const v = readOut(String(req.params.id), String(req.params.name).replace(/[^a-z0-9:_-]/gi, ""));
  if (!v) return res.status(404).json({ error: "not found" });
  res.json(v);
}));
app.get("/api/runs/:id/report", wrap(async (req, res) => {
  const id = String(req.params.id);
  const run = loadRun(id);
  if (!run) return res.status(404).json({ error: "not found" });
  // Rebuild on every view (cheap) so calibration, rate and maths changes apply to past reviews too.
  let report = readOut(id, "synthesis") ? buildReport(run) : readOut(id, "report");
  if (!report) return res.status(404).json({ error: "report not ready" });
  if (run.status === "done" && (run.summary?.p50 !== report.totals.p50 || run.summary?.p80 !== report.totals.p80)) {
    run.summary = { ...(run.summary ?? { blockers: 0, risks: 0 }), p50: report.totals.p50, p80: report.totals.p80, blockers: report.blockers.length, risks: report.risks.length };
    saveRun(run);
  }
  res.json(report);
}));
app.get("/api/runs/:id/report.md", wrap(async (req, res) => {
  const run = loadRun(String(req.params.id));
  const report = run && readOut(run.id, "synthesis") ? buildReport(run) : null;
  if (!report) return res.status(404).send("not ready");
  res.setHeader("Content-Type", "text/markdown; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${String(report.title).replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-guideline.md"`);
  res.send(reportMarkdown(report));
}));
app.get("/api/runs/:id/inputs/:file", wrap(async (req, res) => {
  const p = runFile(String(req.params.id), "inputs", path.basename(String(req.params.file)));
  if (!fs.existsSync(p)) return res.status(404).end();
  res.sendFile(p);
}));
app.post("/api/runs/:id/answers", wrap(async (req, res) => { submitAnswers(String(req.params.id), req.body?.answers ?? {}); res.json({ ok: true }); }));
app.post("/api/runs/:id/resume", wrap(async (req, res) => {
  const status = await authStatus();
  if (!status.loggedIn) return res.status(409).json({ error: "Claude Code is not signed in" });
  startRun(String(req.params.id)); res.json({ ok: true });
}));
app.post("/api/runs/:id/cancel", wrap(async (req, res) => { cancelRun(String(req.params.id)); res.json({ ok: true }); }));
app.delete("/api/runs/:id", wrap(async (req, res) => { cancelRun(String(req.params.id)); deleteRun(String(req.params.id)); res.json({ ok: true }); }));

// Static UI in production.
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get(/^(?!\/api|\/ws).*/, (_req, res) => res.sendFile(path.join(DIST_DIR, "index.html")));
}

const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });

server.on("upgrade", (req, socket, head) => {
  const origin = req.headers.origin;
  if (!okHost(req.headers.host) || (origin && !DEV_ORIGINS.has(origin))) { socket.destroy(); return; }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
});

wss.on("connection", (ws: WebSocket, req: http.IncomingMessage) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (url.pathname === "/ws/terminal") {
    attachTerminal(ws, url.searchParams.get("cmd") ?? "login", () => invalidateAuthCache());
    return;
  }
  if (url.pathname === "/ws/events") {
    const subs = new Set<string>();
    const onRun = (run: any) => { if (subs.has(run.id) || subs.has("*")) ws.send(JSON.stringify({ type: "run", run: { ...run, active: isActive(run.id) } })); };
    const onAct = (runId: string, item: any) => { if (subs.has(runId)) ws.send(JSON.stringify({ type: "activity", runId, item })); };
    hub.on("run", onRun);
    hub.on("activity", onAct);
    ws.on("message", (raw) => {
      try {
        const m = JSON.parse(String(raw));
        if (m.type === "subscribe" && typeof m.runId === "string") subs.add(m.runId);
        if (m.type === "unsubscribe" && typeof m.runId === "string") subs.delete(m.runId);
      } catch { /* ignore */ }
    });
    ws.on("close", () => { hub.off("run", onRun); hub.off("activity", onAct); });
    return;
  }
  ws.close();
});

server.listen(PORT, HOST, () => {
  console.log(`\n  Architect Council → http://localhost:${PORT}  (bound to ${HOST} only)\n`);
});
