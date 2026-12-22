export interface Usage { input: number; output: number; cacheRead: number; cacheWrite: number }
export interface AgentState {
  key: string; role: string; title: string; icon: string; task: string; phase: string;
  model: string; effort: string; status: "pending" | "running" | "done" | "failed" | "skipped";
  startedAt?: number; endedAt?: number; activity?: string; toolCalls: number; usage: Usage; error?: string;
}
export interface Phase { key: string; label: string; status: "pending" | "active" | "done" | "skipped"; startedAt?: number; endedAt?: number }
export interface Run {
  id: string; title: string; createdAt: number; updatedAt: number; mode: "quick" | "full";
  status: "running" | "awaiting_answers" | "done" | "failed" | "cancelled" | "interrupted";
  phase: string; phases: Phase[]; agents: Record<string, AgentState>;
  inputs: { name: string; file: string; kind: string; size: number }[];
  notes: string; usage: Usage; error?: string; active?: boolean;
  summary?: { p50: number; p80: number; blockers: number; risks: number; confidence?: string };
}
export interface Activity { key: string; at: number; type: string; text: string }
export interface AuthStatus {
  installed: boolean; version?: string; loggedIn: boolean; authMethod?: string; subscriptionType?: string;
  planTier?: string; email?: string; orgName?: string; loginExpiresAt?: string; usingApiKey?: boolean; error?: string;
}
export interface Role {
  name: string; title: string; description: string; model: string; effort: string; phase: string;
  icon: string; order: number; optional: boolean; skills: string[]; body: string; override: RoleOverride | null;
}
export interface RoleOverride { model?: string; effort?: string; prompt?: string; skills?: string[] }
export interface Settings {
  concurrency: number; currency: string; defaultRate: number; roleRates: Record<string, number>;
  houseContext: string; roleOverrides: Record<string, RoleOverride>; correlation: number; referenceFactor: number;
  deliveryMode: "traditional" | "ai_assisted" | "ai_agentic" | "ai_native";
  workflowProfile: string;
  velocity: number;
  speedupOverrides: Record<string, Multiplier>;
  aiOverrides: Record<string, Multiplier>;
  aiRealisation: { p10: number; p50: number; p90: number };
  aiToolingPerMonth: number;
  teamSize: number; focusedHoursPerWeek: number; releaseFixedHours: number; releasePct: number; slice1MaxShare: number;
}
export interface Multiplier { low: number; typical: number; high: number }
export interface AiModel { defaults: Record<string, Record<string, Multiplier>>; speedups: Record<string, Multiplier>; labels: Record<string, string>; modes: Record<string, string> }
export interface CalibrationProject {
  id: string; name: string; type: string; stack: string; estimatedHours: number; actualHours: number;
  teamSize?: number; durationWeeks?: number; notes?: string; aiAssisted?: boolean;
}

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const ct = res.headers.get("content-type") || "";
  const body = ct.includes("json") ? await res.json() : await res.text();
  if (!res.ok) throw new Error((body as any)?.error || res.statusText);
  return body as T;
}
const json = (method: string, body: unknown): RequestInit => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export const api = {
  auth: (refresh = false) => req<AuthStatus>(`/api/auth${refresh ? "?refresh=1" : ""}`),
  council: () => req<{ roles: Role[]; skills: { name: string; description: string; chars: number }[] }>("/api/council"),
  settings: () => req<Settings>("/api/settings"),
  aiModel: () => req<AiModel>("/api/ai-model"),
  saveSettings: (s: Partial<Settings>) => req<Settings>("/api/settings", json("PUT", s)),
  calibration: () => req<CalibrationProject[]>("/api/calibration"),
  saveCalibration: (l: CalibrationProject[]) => req<CalibrationProject[]>("/api/calibration", json("PUT", l)),
  runs: () => req<Run[]>("/api/runs"),
  run: (id: string) => req<{ run: Run; intake: any; activity: Activity[] }>(`/api/runs/${id}`),
  out: (id: string, name: string) => req<any>(`/api/runs/${id}/out/${name}`),
  report: (id: string) => req<any>(`/api/runs/${id}/report`),
  createRun: (fd: FormData) => req<Run>("/api/runs", { method: "POST", body: fd }),
  answer: (id: string, answers: Record<string, string>) => req(`/api/runs/${id}/answers`, json("POST", { answers })),
  resume: (id: string) => req(`/api/runs/${id}/resume`, { method: "POST" }),
  cancel: (id: string) => req(`/api/runs/${id}/cancel`, { method: "POST" }),
  remove: (id: string) => req(`/api/runs/${id}`, { method: "DELETE" }),
};
