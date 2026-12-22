// Loads the council (roles + knowledge skills) and user settings from disk.
import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { COUNCIL_DIR, DATA_DIR } from "./paths.js";
import { DEFAULT_WORKFLOW, type DeliveryMode, type Multiplier, type Speedup, type WorkType } from "./aimodel.js";

export interface RoleOverride { model?: string; effort?: string; prompt?: string; skills?: string[] }

export interface Role {
  name: string;
  title: string;
  description: string;
  model: string;
  effort: string;
  phase: string;
  icon: string;
  order: number;
  optional: boolean;
  skills: string[];
  body: string;
}

export interface Settings {
  concurrency: number;
  currency: string;
  defaultRate: number;
  roleRates: Record<string, number>;
  houseContext: string;
  /** Per-role tuning: model, effort, an edited role prompt, and the knowledge packs to load. */
  roleOverrides: Record<string, RoleOverride>;
  correlation: number;
  /** Reference-class multiplier on totals. 0 = auto (agency median if ≥3 calibrated projects, else the industry prior). */
  referenceFactor: number;
  /** How the agency builds. Estimators give traditional hours; the server converts per work type. */
  deliveryMode: DeliveryMode;
  /** User overrides of the AI multipliers for the current delivery mode. */
  aiOverrides: Partial<Record<WorkType, Multiplier>>;
  /** Fraction of the modelled AI saving that actually materialises across the project (shared, fully correlated). */
  aiRealisation: { p10: number; p50: number; p90: number };
  /** AI tooling cost per engineer-month (subscriptions/tokens), in settings.currency. */
  aiToolingPerMonth: number;
  /** AI-native: how the team builds (every agent reads it). */
  workflowProfile: string;
  /** AI-native: the agency's observed overall speed-up vs a traditional senior team (traditional ÷ agency hours). */
  velocity: number;
  /** AI-native: per-work-type speed-up overrides. */
  speedupOverrides: Partial<Record<WorkType, Speedup>>;
  /** Engineers working on the project at once. With focusedHoursPerWeek, turns slice hours into calendar weeks. 0 = hours only. */
  teamSize: number;
  /** Focused engineering hours per engineer per week (excludes meetings and admin). */
  focusedHoursPerWeek: number;
  /** Fixed hours each release slice costs to take live: deploy and verify, release notes, feedback review. */
  releaseFixedHours: number;
  /** Extra per-slice release work as a % of the slice's build hours: regression pass and post-release fixes. */
  releasePct: number;
  /** Warn when slice 1 is more than this share of all slice hours (0–1). */
  slice1MaxShare: number;
}

export interface CalibrationProject {
  id: string;
  name: string;
  type: string;
  stack: string;
  estimatedHours: number;
  actualHours: number;
  teamSize?: number;
  durationWeeks?: number;
  notes?: string;
  /** Built with AI coding agents/assistants. Only these calibrate AI-mode estimates. */
  aiAssisted?: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  concurrency: 3,
  currency: "USD",
  defaultRate: 0,
  roleRates: {},
  houseContext: "",
  roleOverrides: {},
  correlation: 0.3,
  referenceFactor: 0,
  deliveryMode: "ai_native",
  aiOverrides: {},
  aiRealisation: { p10: 0.5, p50: 1.0, p90: 1.25 },
  aiToolingPerMonth: 200,
  workflowProfile: DEFAULT_WORKFLOW,
  velocity: 6,
  speedupOverrides: {},
  teamSize: 3,
  focusedHoursPerWeek: 30,
  releaseFixedHours: 6,
  releasePct: 8,
  slice1MaxShare: 0.4,
};
export const INDUSTRY_PRIOR = 1.0;

export function loadRoles(): Role[] {
  const dir = path.join(COUNCIL_DIR, "agents");
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".md"))
    .map((f) => {
      const { data, content } = matter(fs.readFileSync(path.join(dir, f), "utf8"));
      return {
        name: String(data.name),
        title: String(data.title ?? data.name),
        description: String(data.description ?? ""),
        model: String(data.model ?? "opus"),
        effort: String(data.effort ?? "high"),
        phase: String(data.phase ?? "specialist"),
        icon: String(data.icon ?? "User"),
        order: Number(data.order ?? 99),
        optional: !!data.optional,
        skills: Array.isArray(data.skills) ? data.skills.map(String) : [],
        body: content.trim(),
      };
    })
    .sort((a, b) => a.order - b.order);
}

export function loadSkill(name: string): string {
  const p = path.join(COUNCIL_DIR, "skills", name, "SKILL.md");
  if (!fs.existsSync(p)) return "";
  return matter(fs.readFileSync(p, "utf8")).content.trim();
}

export function listSkills(): { name: string; description: string; chars: number }[] {
  const dir = path.join(COUNCIL_DIR, "skills");
  return fs.readdirSync(dir).filter((d) => fs.existsSync(path.join(dir, d, "SKILL.md"))).map((d) => {
    const { data, content } = matter(fs.readFileSync(path.join(dir, d, "SKILL.md"), "utf8"));
    return { name: d, description: String(data.description ?? ""), chars: content.length };
  });
}

function readJson<T>(file: string, fallback: T): T {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; }
}
function writeJson(file: string, value: unknown) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, file);
}

const settingsFile = () => path.join(DATA_DIR, "settings.json");
const calibrationFile = () => path.join(DATA_DIR, "calibration.json");

export function getSettings(): Settings { return { ...DEFAULT_SETTINGS, ...readJson(settingsFile(), {}) }; }
export function saveSettings(s: Partial<Settings>): Settings {
  const merged = { ...getSettings(), ...s };
  merged.concurrency = Math.max(1, Math.min(6, Math.round(Number(merged.concurrency) || 3)));
  // Role overrides: keep only known keys; drop empty prompts and empty overrides.
  const known = new Set(listSkills().map((k) => k.name));
  for (const [name, raw] of Object.entries(merged.roleOverrides ?? {})) {
    const o = (raw ?? {}) as RoleOverride;
    const clean: RoleOverride = {};
    if (o.model) clean.model = String(o.model);
    if (o.effort) clean.effort = String(o.effort);
    if (typeof o.prompt === "string" && o.prompt.trim()) clean.prompt = o.prompt.slice(0, 40000);
    if (Array.isArray(o.skills)) clean.skills = [...new Set(o.skills.map(String).filter((k) => known.has(k)))];
    if (Object.keys(clean).length) merged.roleOverrides[name] = clean; else delete merged.roleOverrides[name];
  }
  merged.correlation = Math.max(0, Math.min(1, Number(merged.correlation) || 0));
  merged.referenceFactor = Math.max(0, Math.min(3, Number(merged.referenceFactor) || 0));
  if (!["traditional", "ai_assisted", "ai_agentic", "ai_native"].includes(merged.deliveryMode)) merged.deliveryMode = "ai_native";
  merged.velocity = Math.max(1, Math.min(20, Number(merged.velocity) || 6));
  merged.workflowProfile = String(merged.workflowProfile ?? "").trim() || DEFAULT_WORKFLOW;
  for (const [k, m] of Object.entries(merged.speedupOverrides ?? {})) {
    const v = m as Speedup;
    if (!v || ![v.low, v.typical, v.high].every((x) => Number.isFinite(+x) && +x >= 0.5 && +x <= 30)) delete (merged.speedupOverrides as any)[k];
    else (merged.speedupOverrides as any)[k] = { low: Math.min(+v.low, +v.typical), typical: +v.typical, high: Math.max(+v.high, +v.typical) };
  }
  const R = merged.aiRealisation ?? DEFAULT_SETTINGS.aiRealisation;
  const c = (x: any, d: number) => Math.max(0, Math.min(1.5, Number.isFinite(+x) ? +x : d));
  const r = [c(R.p10, 0.5), c(R.p50, 1.0), c(R.p90, 1.25)].sort((a, b) => a - b);
  merged.aiRealisation = { p10: r[0], p50: r[1], p90: r[2] };
  merged.aiToolingPerMonth = Math.max(0, Number(merged.aiToolingPerMonth) || 0);
  const clamp = (x: any, lo: number, hi: number, d: number) => { const n = Number(x); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };
  const D = DEFAULT_SETTINGS;
  merged.teamSize = clamp(merged.teamSize, 0, 50, D.teamSize);
  merged.focusedHoursPerWeek = clamp(merged.focusedHoursPerWeek, 0, 60, D.focusedHoursPerWeek);
  merged.releaseFixedHours = clamp(merged.releaseFixedHours, 0, 80, D.releaseFixedHours);
  merged.releasePct = clamp(merged.releasePct, 0, 50, D.releasePct);
  merged.slice1MaxShare = clamp(merged.slice1MaxShare, 0.1, 0.9, D.slice1MaxShare);
  for (const [k, m] of Object.entries(merged.aiOverrides ?? {})) {
    const v = m as Multiplier;
    if (!v || ![v.low, v.typical, v.high].every((x) => Number.isFinite(+x) && +x > 0 && +x <= 3)) delete (merged.aiOverrides as any)[k];
    else (merged.aiOverrides as any)[k] = { low: Math.min(+v.low, +v.typical), typical: +v.typical, high: Math.max(+v.high, +v.typical) };
  }
  writeJson(settingsFile(), merged);
  return merged;
}
export function getCalibration(): CalibrationProject[] { return readJson(calibrationFile(), []); }
export function saveCalibration(list: CalibrationProject[]) { writeJson(calibrationFile(), list); return list; }

/** The multiplier applied to totals, with an explanation of where it came from. */
export function referenceFactor(settings: Settings): { factor: number; source: string } {
  if (settings.referenceFactor > 0) return { factor: settings.referenceFactor, source: "set manually in Settings" };
  const aiMode = settings.deliveryMode !== "traditional";
  // Calibrate AI-mode estimates only against AI-era projects (and traditional against traditional).
  const cal = getCalibration().filter((c) => c.estimatedHours > 0 && c.actualHours > 0 && !!c.aiAssisted === aiMode);
  if (cal.length >= 3) {
    const r = cal.map((c) => c.actualHours / c.estimatedHours).sort((a, b) => a - b);
    const median = r.length % 2 ? r[(r.length - 1) / 2] : (r[r.length / 2 - 1] + r[r.length / 2]) / 2;
    return { factor: Math.round(Math.max(0.7, Math.min(2.5, median)) * 100) / 100, source: `median actual ÷ estimate across ${cal.length} of your past ${aiMode ? "AI-assisted " : ""}projects` };
  }
  return { factor: INDUSTRY_PRIOR, source: "uncalibrated: no factor applied yet. Log 3 or more finished projects (estimate vs actual) on the Calibration page and every total will reflect how your team really delivers." };
}

export function effectiveRole(role: Role, settings: Settings, modeOverride?: { model?: string; effort?: string }) {
  const o = settings.roleOverrides[role.name] ?? {};
  return { model: o.model || modeOverride?.model || role.model, effort: o.effort || modeOverride?.effort || role.effort };
}

/** The role as agents see it: the edited prompt and knowledge packs if the user tuned them. council-standards always stays. */
export function tunedRole(role: Role, settings: Settings): Role {
  const o = settings.roleOverrides[role.name] ?? {};
  const skills = o.skills ? ["council-standards", ...o.skills.filter((k) => k !== "council-standards")] : role.skills;
  return { ...role, body: o.prompt?.trim() || role.body, skills };
}

export { readJson, writeJson };
