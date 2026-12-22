// AI-assisted delivery model: how much each type of work compresses when the team builds with AI coding agents.
// Estimators give traditional (unassisted senior team) hours; the server converts per work type.
// Multipliers are AI-assisted hours ÷ traditional hours, as [low, typical, high]:
//   typical scales the item's best/likely/worst; low–high is the plausible range of the multiplier itself,
//   added as per-item uncertainty (it widens P80/P90 but doesn't move the expected value).
import type { WORK_TYPES } from "./schemas.js";

export type WorkType = (typeof WORK_TYPES)[number];
export type DeliveryMode = "traditional" | "ai_assisted" | "ai_agentic" | "ai_native";
export type Multiplier = { low: number; typical: number; high: number };

export const WORK_TYPE_LABEL: Record<WorkType, string> = {
  scaffold_crud_ui: "Scaffolding, CRUD & standard UI",
  business_logic: "Standard business logic & APIs",
  complex_logic: "Complex / novel logic",
  integration: "Third-party integrations",
  data_migration: "Data migration",
  infra_devops: "Infra-as-code & CI/CD",
  test_automation: "Automated tests",
  qa_manual: "Manual QA & UAT support",
  code_review: "Code review & AI-output verification",
  debug_stabilise: "Debugging & stabilisation",
  security_compliance: "Security & compliance",
  design_ux: "UX / UI design",
  docs: "Documentation & handover",
  pm_comms: "PM, meetings & client comms",
  external: "External approvals & vendor work",
};

// Evidence-based defaults (research 2026-12-21, from published studies and vendor reports).
// Anchors:
//   - Copilot RCT −55.8% on a greenfield scaffold task: the upper bound
//   - Google RCT ~−21%; Cui et al. field experiments +26% tasks
//   - METR 2025: −19% (slower) for experts in their own large repos; METR 2026 ≈ +18%, unreliable
//   - Stanford ~100k devs: greenfield-simple +35–40%, brownfield-complex 0–10%
//   - DORA 2025: faster delivery, lower stability
//   - Faros/LinearB: review time up 91% to 5×
// Implementation rows include the developer's own prompting and checking of AI output; code review is its own row.
const identity: Multiplier = { low: 1, typical: 1, high: 1 };
const agentic: Record<WorkType, Multiplier> = {
  scaffold_crud_ui: { low: 0.3, typical: 0.5, high: 0.75 },        // derived (Copilot RCT upper bound, Stanford greenfield-simple)
  business_logic: { low: 0.55, typical: 0.75, high: 0.95 },        // derived
  complex_logic: { low: 0.8, typical: 0.95, high: 1.2 },           // derived (Stanford complex 0–15%, METR slowdown)
  integration: { low: 0.6, typical: 0.8, high: 1.05 },             // rule of thumb (no measured study)
  data_migration: { low: 0.6, typical: 0.8, high: 1.0 },           // rule of thumb; code-only migrations can reach 0.3–0.6
  infra_devops: { low: 0.6, typical: 0.8, high: 1.0 },             // derived / rule of thumb
  test_automation: { low: 0.3, typical: 0.5, high: 0.7 },          // derived
  qa_manual: { low: 0.9, typical: 1.0, high: 1.3 },                // derived: more generated code to test, lower stability (DORA)
  code_review: { low: 1.0, typical: 1.3, high: 2.0 },              // derived: bigger PRs, review time +91%…5× (vendor data)
  debug_stabilise: { low: 0.7, typical: 1.0, high: 1.4 },          // derived: rework 2.6× in Stanford case; comprehension loss
  security_compliance: { low: 0.8, typical: 1.0, high: 1.3 },      // derived: AI code insecure in ~45% of tasks (Veracode)
  design_ux: { low: 0.7, typical: 0.85, high: 1.0 },               // rule of thumb
  docs: { low: 0.4, typical: 0.6, high: 0.85 },                    // rule of thumb
  pm_comms: { low: 0.85, typical: 1.0, high: 1.15 },               // rule of thumb
  external: identity,                                              // approvals and waits are calendar time, not effort
};
// "AI-assisted" (autocomplete/chat): roughly 60% of the agentic gain; the review burden is smaller.
const soften = (m: Multiplier, f = 0.6): Multiplier => ({
  low: +(1 - (1 - m.low) * f).toFixed(2), typical: +(1 - (1 - m.typical) * f).toFixed(2), high: +(1 - (1 - m.high) * f).toFixed(2),
});
export const DEFAULT_MULTIPLIERS: Record<Exclude<DeliveryMode, "traditional" | "ai_native">, Record<WorkType, Multiplier>> = {
  ai_agentic: agentic,
  ai_assisted: Object.fromEntries(Object.entries(agentic).map(([k, m]) => [k, soften(m)])) as Record<WorkType, Multiplier>,
};

export const MODE_LABEL: Record<DeliveryMode, string> = {
  traditional: "Traditional (no AI tooling)",
  ai_assisted: "AI-assisted (autocomplete & chat)",
  ai_agentic: "AI-agentic, legacy conversion model (traditional hours × industry multipliers)",
  ai_native: "AI-native (Claude Code with skills, plugins, subagents and automatic review)",
};

export function multiplierFor(mode: DeliveryMode, type: string | undefined, overrides?: Partial<Record<WorkType, Multiplier>>): Multiplier {
  if (mode === "traditional") return identity;
  if (mode === "ai_native") mode = "ai_agentic"; // legacy reports only
  const t = (type && type in WORK_TYPE_LABEL ? type : "business_logic") as WorkType;
  return overrides?.[t] ?? DEFAULT_MULTIPLIERS[mode][t];
}

export type AiClass = "A" | "B" | "C" | "D";
export const AI_CLASS_LABEL: Record<AiClass, string> = {
  A: "Agent-first", B: "Agent-assisted", C: "Human-led", D: "Not compressible",
};
/** Share of an item's AI-assisted hours that is human verification (review, testing, hardening). */
export const VERIFY_SHARE: Record<AiClass, number> = { A: 0.45, B: 0.4, C: 0.3, D: 0 };

/** Adjust a work-type multiplier for the item's AI class and spec clarity (practitioner priors, see practice.md §6). */
export function adjustForClass(m: Multiplier, cls: string | undefined, clarity: string | undefined): Multiplier {
  if (cls === "D") return { low: 1, typical: 1, high: 1 };
  let r = { ...m };
  if (cls === "C") r = { low: Math.max(r.low, 0.75), typical: Math.max(r.typical, 0.85), high: Math.max(r.high, 1.05) };
  // Agents amplify ambiguity: an unclear spec keeps only part of the AI *saving*. It never makes work dearer than
  // traditional (traditional estimates already price the ambiguity itself).
  const keep = clarity === "vague" ? 0.3 : clarity === "partial" ? 0.7 : 1;
  const k = (x: number) => (x < 1 ? 1 - (1 - x) * keep : x);
  if (keep !== 1) r = { low: k(r.low), typical: k(r.typical), high: k(r.high) };
  return { low: +r.low.toFixed(3), typical: +r.typical.toFixed(3), high: +r.high.toFixed(3) };
}

export function guessClass(type: string): AiClass {
  if (["pm_comms", "external", "qa_manual"].includes(type)) return "D";
  if (["complex_logic", "security_compliance", "debug_stabilise", "code_review"].includes(type)) return "C";
  if (["scaffold_crud_ui", "test_automation", "docs"].includes(type)) return "A";
  return "B";
}

/** Heuristic for older outputs without a work_type. */
export function guessWorkType(title = "", area = "", role = ""): WorkType {
  const s = `${title} ${area} ${role}`.toLowerCase();
  if (/uat|manual qa|device test|exploratory|regression/.test(s)) return "qa_manual";
  if (/code review|peer review|pr review|review of generated|verification/.test(s)) return "code_review";
  if (/e2e|unit test|integration test|test automation|tests?\b/.test(s)) return "test_automation";
  if (/pm\b|project management|kickoff|meeting|status|client comm|discovery|raid|ceremon/.test(s)) return "pm_comms";
  if (/design|figma|wireframe|ux\b|ui kit/.test(s)) return "design_ux";
  if (/hypercare|stabilis|stabiliz|bug.?fix|debug/.test(s)) return "debug_stabilise";
  if (/dpia|gdpr|security|threat|pen.?test|compliance|privacy|audit/.test(s)) return "security_compliance";
  if (/migrat|backfill|import/.test(s)) return "data_migration";
  if (/stripe|google|sms|webhook|integrat|oauth|api client|sync/.test(s)) return "integration";
  if (/ci\/cd|terraform|infra|devops|pipeline|environment|aws|deploy/.test(s)) return "infra_devops";
  if (/doc|handover|training|guide/.test(s)) return "docs";
  if (/store submission|app review|approval|vendor|kyc/.test(s)) return "external";
  if (/crud|screen|form|scaffold|admin|list|table|ui\b|page/.test(s)) return "scaffold_crud_ui";
  return "business_logic";
}

// ---------------------------------------------------------------- AI-native model
// Speed-up = traditional senior-team hours ÷ this agency's human hours, for an AI-native team (Claude Code as the
// primary builder, custom skills/plugins/subagents, AI code review on every PR, agent-written tests).
// Estimators estimate the agency's hours directly; these are their priors and the server's sanity check.
// Population studies of average adopters (METR, Google, DORA) are the wrong reference class for this team.
export type Speedup = { low: number; typical: number; high: number };
export const DEFAULT_SPEEDUP: Record<WorkType, Speedup> = {
  // Generative: the agent writes, runs and iterates; the developer pilots (0.5–1.5h per full feature).
  scaffold_crud_ui: { low: 8, typical: 12, high: 16 },
  business_logic: { low: 6, typical: 8, high: 12 },
  test_automation: { low: 8, typical: 12, high: 16 },
  docs: { low: 6, typical: 10, high: 15 },
  data_migration: { low: 4, typical: 6, high: 10 },
  infra_devops: { low: 3, typical: 5, high: 8 },
  design_ux: { low: 3, typical: 5, high: 8 },
  integration: { low: 3, typical: 5, high: 8 },
  code_review: { low: 3, typical: 5, high: 8 },
  // Investigative: diagnosis, unfamiliar or undocumented systems, quality tuning.
  complex_logic: { low: 2.5, typical: 3.5, high: 5 },
  security_compliance: { low: 2, typical: 3, high: 4 },
  debug_stabilise: { low: 1.5, typical: 2, high: 3 },
  qa_manual: { low: 1.5, typical: 2.5, high: 4 },
  // Operational: people, approvals, waiting.
  pm_comms: { low: 1, typical: 1.2, high: 1.5 },
  external: { low: 1, typical: 1, high: 1 },
};
export function speedupFor(type: string | undefined, overrides?: Partial<Record<WorkType, Speedup>>): Speedup {
  const t = (type && type in WORK_TYPE_LABEL ? type : "business_logic") as WorkType;
  return overrides?.[t] ?? DEFAULT_SPEEDUP[t];
}
export const DEFAULT_WORKFLOW = `Claude Code is the builder and the developer is the pilot. The developer describes the outcome; Claude Code writes the code, runs it, reads the output and iterates until it works. Developers review at checkpoints and vouch for the result; they rarely type production code.
- Workflow for every non-trivial change: catchup → create-plan → implementation doc → \`do\` executes each phase in an isolated subagent (independent phases run in parallel) → the production-code-review skill reviews every PR → structured commit and PR. Hooks run lint and syntax checks automatically.
- Agents write and run the tests (pytest/vitest, pnpm build, migrations up and down) and use Playwright MCP to see and drive the UI. Postgres, AWS, CloudWatch, Context7, GitHub and Linear MCPs are connected.
- Engineers own architecture, judgment calls, integration against real third-party systems, PHI/money-path review, production debugging and client communication.
- Paid hours are piloting hours. Agents running unattended don't add hours. Elapsed time (CI runs, vendor approvals) is reported separately from effort.`;
