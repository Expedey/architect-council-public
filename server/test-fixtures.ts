// Builds realistic run directories on disk for report tests. Not a test file itself.
import fs from "node:fs";
import path from "node:path";

const W = (id: string, area: string, title: string, work_type: string, ai_class: string, tier: string, depends_on: string[] = []) =>
  ({ id, area, title, description: `${title}.`, role: "Backend", work_type, ai_class, spec_clarity: "clear", tier, depends_on, source_roles: ["backend-lead"] });

export const WBS = [
  W("BE-01", "Foundation & DevOps", "Repo, CI and environments", "infra_devops", "A", "mvp"),
  W("BE-02", "Identity & Security", "Sign-up, login and roles", "business_logic", "C", "mvp", ["BE-01"]),
  W("BE-03", "Core domain", "Create and manage bookings", "business_logic", "B", "mvp", ["BE-02"]),
  W("BE-04", "Core domain", "Availability engine", "complex_logic", "C", "full", ["BE-03"]),
  W("BE-05", "Integrations", "Stripe payments", "integration", "C", "full", ["BE-03"]),
  W("BE-06", "Back-office", "Admin reports", "scaffold_crud_ui", "A", "optional", ["BE-03"]),
  W("GAP-01", "Quality", "UAT support", "qa_manual", "D", "mvp"),
];
const HOURS: Record<string, [number, number, number]> = {
  "BE-01": [8, 12, 20], "BE-02": [16, 24, 40], "BE-03": [20, 32, 56], "BE-04": [24, 40, 80],
  "BE-05": [16, 28, 50], "BE-06": [8, 14, 24], "GAP-01": [8, 12, 20],
};
const est = (ids = Object.keys(HOURS)) => ids.map((id) => ({ id, best: HOURS[id][0], likely: HOURS[id][1], worst: HOURS[id][2], rationale: "fixture" }));

export const SLICING = {
  slices: [
    { id: "S1", name: "Book a slot", outcome: "Pilot clinics take bookings", users: "Pilot clinics", release_type: "live_pilot", learning_goal: "Do clinics use it daily?", success_signal: "3 clinics book 20 slots in week 1", item_ids: ["BE-01", "BE-02", "BE-03", "GAP-01"], reorderable: false, client_decisions: [{ decision: "Name pilot clinics", needed_by: "S1 start" }], why_here: "Core journey" },
    { id: "S2", name: "Real availability", outcome: "Availability is computed", users: "All clinics", release_type: "live_all", learning_goal: "Does the engine hold up?", success_signal: "No double bookings", item_ids: ["BE-04"], reorderable: false, client_decisions: [], why_here: "Needs bookings" },
    { id: "S3", name: "Take payments", outcome: "Patients pay deposits", users: "All clinics", release_type: "live_all", learning_goal: "Do deposits cut no-shows?", success_signal: "No-shows drop", item_ids: ["BE-05"], reorderable: true, client_decisions: [{ decision: "Stripe account", needed_by: "S3 start" }], why_here: "Value after core" },
  ],
  backlog: [{ item_id: "BE-06", reason: "Wait for pilot feedback" }],
  slicing_notes_md: "Notes.",
  client_message_md: "Hi <client>, …",
};

export const SYNTHESIS = {
  title: "CareSlot", executive_summary_md: "Summary.", recommended_approach_md: "Approach.", decisions: [], conflicts_resolved: [],
  estimate_adjustments: [], new_items: [], work_type_corrections: [], tier_corrections: [], slice_assignments: [] as any[],
  client_pricing_note_md: "Pricing.", final_risks: [], open_questions: [], assumptions: [], not_in_scope: [], minority_report: [],
  readiness: { verdict: "conditional", summary: "OK", conditions: [] }, confidence: { level: "medium", reason: "fixture" },
  editor_briefs: { design: "", build: "", operations: "" },
};

/** Writes a run under <dataDir>/runs/<id>. Options decide which outputs exist. */
export function writeRun(dataDir: string, id: string, opts: { mode: "full" | "quick"; slicing?: any; synthesis?: any; redteam?: any; noSynthesis?: boolean }) {
  const dir = path.join(dataDir, "runs", id);
  for (const d of ["out", "context", "inputs", "logs", "agents"]) fs.mkdirSync(path.join(dir, d), { recursive: true });
  const out = (name: string, v: unknown) => fs.writeFileSync(path.join(dir, "out", `${name}.json`), JSON.stringify(v));
  const estimators = opts.mode === "quick" ? ["estimator-bottom-up"] : ["estimator-bottom-up", "estimator-delivery", "estimator-skeptic"];
  const agents: Record<string, any> = {};
  for (const e of estimators) agents[e] = { key: e, role: e, title: e, icon: "Calculator", task: "", phase: "estimation", model: "opus", effort: "high", status: "done", toolCalls: 0, usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } };
  fs.writeFileSync(path.join(dir, "run.json"), JSON.stringify({
    id, title: "Fixture", createdAt: 1, updatedAt: 1, mode: opts.mode, status: "done", phase: "synthesis",
    phases: ["intake", "questions", "specialists", "consolidation", "estimation", "reconcile", "slicing", "redteam", "synthesis"].map((key) => ({ key, label: key, status: "done" })), agents, inputs: [], notes: "", usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
  }));
  out("intake", { project_title: "CareSlot" });
  out("consolidation", { wbs: WBS, conflicts: [], gaps_added: [], sequencing_notes: "" });
  const overheads = [{ name: "PM", percent: 12, work_type: "pm_comms", rationale: "fixture" }, { name: "Code review", percent: 10, work_type: "code_review", rationale: "fixture" }];
  estimators.forEach((e, i) => out(`estimate-${e}`, {
    items: est().map((x) => ({ ...x, likely: x.likely * (1 + i * 0.1) })),
    added_items: opts.mode === "quick" ? [{ id: "NEW-EB-01", area: "Quality", title: "Seed data", role: "Backend", work_type: "scaffold_crud_ui", best: 3, likely: 5, worst: 9, rationale: "fixture" }] : [],
    overheads, calibration_note: "", biggest_uncertainties: [],
  }));
  if (opts.mode === "full") out("reconcile", { items: est().map((x) => ({ ...x, ...(({ area, title, role, work_type }) => ({ area, title, role, work_type }))(WBS.find((w) => w.id === x.id)!) })), overheads, method_note: "" });
  if (opts.slicing) out("slicing", opts.slicing);
  if (opts.redteam) out("redteam", opts.redteam);
  if (!opts.noSynthesis) out("synthesis", opts.synthesis ?? SYNTHESIS);
  return dir;
}
