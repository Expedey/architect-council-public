// Runs live on disk: data/runs/<id>/{run.json, inputs/, context/, out/, agents/, logs/}
import fs from "node:fs";
import path from "node:path";
import { customAlphabet } from "nanoid";
import mammoth from "mammoth";
import { RUNS_DIR } from "./paths.js";
import { readJson, writeJson } from "./council.js";

export const PHASES = [
  { key: "intake", label: "Intake" },
  { key: "questions", label: "Clarify" },
  { key: "specialists", label: "Specialists" },
  { key: "consolidation", label: "Work breakdown" },
  { key: "estimation", label: "Delphi estimate" },
  { key: "reconcile", label: "Reconcile" },
  { key: "slicing", label: "Slicing" },
  { key: "redteam", label: "Red team" },
  { key: "synthesis", label: "Synthesis" },
] as const;
export type PhaseKey = (typeof PHASES)[number]["key"];

export type RunStatus = "running" | "awaiting_answers" | "done" | "failed" | "cancelled" | "interrupted";
export type AgentStatus = "pending" | "running" | "done" | "failed" | "skipped";

export interface Usage { input: number; output: number; cacheRead: number; cacheWrite: number }
export interface AgentState {
  key: string;
  role: string;
  title: string;
  icon: string;
  task: string;
  phase: PhaseKey;
  model: string;
  effort: string;
  status: AgentStatus;
  startedAt?: number;
  endedAt?: number;
  activity?: string;
  toolCalls: number;
  usage: Usage;
  error?: string;
}
export interface RunInput { name: string; file: string; kind: string; size: number }
export interface Run {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  mode: "quick" | "full";
  status: RunStatus;
  phase: PhaseKey;
  phases: { key: PhaseKey; label: string; status: "pending" | "active" | "done" | "skipped"; startedAt?: number; endedAt?: number }[];
  agents: Record<string, AgentState>;
  inputs: RunInput[];
  notes: string;
  answers?: Record<string, string>;
  forcedSpecialists?: string[];
  /** Estimation model the run was produced with. "native" = module-level agency hours; absent = legacy conversion. */
  method?: "native";
  usage: Usage;
  error?: string;
  summary?: { p50: number; p80: number; blockers: number; risks: number; confidence?: string };
  /** Phases added to this run after it was created (it started on an older version of the pipeline). */
  addedPhases?: string[];
  /** The Delphi estimates were finished before the slicing phase existed for this run. */
  estimatedBeforeSlicing?: boolean;
}

const nano = customAlphabet("abcdefghijkmnpqrstuvwxyz23456789", 10);
export const runDir = (id: string) => path.join(RUNS_DIR, id.replace(/[^a-z0-9-]/gi, ""));
export const runFile = (id: string, ...p: string[]) => path.join(runDir(id), ...p);

export function loadRun(id: string): Run | null {
  const r = readJson<Run | null>(runFile(id, "run.json"), null);
  if (r && Array.isArray(r.phases)) normalizePhases(r); // runs created before a phase was added
  return r;
}
/**
 * Brings a run's stored phase list in line with PHASES (runs keep their own copy, made at creation).
 * Missing phases are added in order: "skipped" if a later phase already finished, else "pending".
 * Returns true if anything changed.
 */
export function normalizePhases(run: Run): boolean {
  const have = new Map(run.phases.map((p) => [p.key, p]));
  if (PHASES.length === run.phases.length && PHASES.every((p, i) => run.phases[i].key === p.key)) return false;
  const next: Run["phases"] = PHASES.map((p, i) => {
    const cur = have.get(p.key);
    if (cur) return cur;
    const laterFinished = PHASES.slice(i + 1).some((q) => ["done", "skipped"].includes(have.get(q.key)?.status ?? ""));
    run.addedPhases = [...new Set([...(run.addedPhases ?? []), p.key])];
    // Estimates already made under the old rules may price release work inside items and overheads.
    if (p.key === "slicing" && have.get("estimation")?.status === "done") run.estimatedBeforeSlicing = true;
    return { key: p.key, label: p.label, status: laterFinished ? "skipped" : "pending" };
  });
  run.phases = next;
  return true;
}

export function saveRun(run: Run) {
  run.updatedAt = Date.now();
  writeJson(runFile(run.id, "run.json"), run);
}
export function listRuns(): Run[] {
  if (!fs.existsSync(RUNS_DIR)) return [];
  return fs
    .readdirSync(RUNS_DIR)
    .map((id) => loadRun(id))
    .filter((r): r is Run => !!r)
    .sort((a, b) => b.createdAt - a.createdAt);
}
export function deleteRun(id: string) {
  const dir = runDir(id);
  if (fs.existsSync(dir) && path.dirname(dir) === RUNS_DIR) fs.rmSync(dir, { recursive: true, force: true });
}

export function readOut<T = any>(id: string, name: string): T | null {
  return readJson<T | null>(runFile(id, "out", name + ".json"), null);
}
export function writeOut(id: string, name: string, value: unknown) {
  writeJson(runFile(id, "out", name + ".json"), value);
}

const SAFE = (s: string) => s.replace(/[^a-zA-Z0-9._ -]/g, "_").replace(/\s+/g, "-").slice(0, 120) || "file";

export async function createRun(opts: {
  title: string;
  mode: "quick" | "full";
  notes: string;
  files: { originalname: string; buffer: Buffer; size: number }[];
  forcedSpecialists?: string[];
}): Promise<Run> {
  const id = nano();
  const dir = runDir(id);
  for (const d of ["inputs", "context", "out", "agents", "logs"]) fs.mkdirSync(path.join(dir, d), { recursive: true });
  const inputs: RunInput[] = [];
  for (const f of opts.files) {
    const name = SAFE(f.originalname);
    const ext = path.extname(name).toLowerCase();
    if (ext === ".docx") {
      const { value } = await mammoth.convertToHtml({ buffer: f.buffer });
      const text = value.replace(/<\/(p|h\d|li|tr)>/g, "\n").replace(/<li>/g, "- ").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;/g, "'").replace(/&quot;/g, '"');
      const out = name.replace(/\.docx$/i, ".md");
      fs.writeFileSync(path.join(dir, "inputs", out), text);
      inputs.push({ name: f.originalname, file: out, kind: "docx→md", size: f.size });
    } else {
      fs.writeFileSync(path.join(dir, "inputs", name), f.buffer);
      inputs.push({ name: f.originalname, file: name, kind: ext.replace(".", "") || "file", size: f.size });
    }
  }
  if (opts.notes.trim()) {
    fs.writeFileSync(path.join(dir, "inputs", "notes-from-agency.md"), `# Notes from the agency\n\n${opts.notes.trim()}\n`);
    inputs.push({ name: "Notes", file: "notes-from-agency.md", kind: "notes", size: opts.notes.length });
  }
  const run: Run = {
    id,
    title: opts.title.trim() || "Untitled review",
    createdAt: Date.now(),
    updatedAt: Date.now(),
    mode: opts.mode,
    status: "running",
    phase: "intake",
    phases: PHASES.map((p) => ({ key: p.key, label: p.label, status: "pending" as const })),
    agents: {},
    inputs,
    notes: opts.notes,
    forcedSpecialists: opts.forcedSpecialists,
    method: "native",
    usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
  };
  saveRun(run);
  return run;
}
