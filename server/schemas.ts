// JSON Schemas for each structured step. Passed to `claude -p --json-schema`.
const str = { type: "string" } as const;
const strArr = { type: "array", items: { type: "string" } } as const;
const num = { type: "number" } as const;
const obj = (properties: Record<string, any>, required = Object.keys(properties)) => ({
  type: "object",
  properties,
  required,
  // Extra keys are tolerated (we only read known fields). Strictness here made 100k-char outputs fail on one stray key.
  additionalProperties: true,
});

export const intakeSchema = obj({
  project_title: str,
  project_summary: str,
  project_type: str,
  actors: strArr,
  functional_requirements: {
    type: "array",
    items: obj({ id: str, title: str, detail: str, priority: { type: "string", enum: ["must", "should", "could"] }, source: str }),
  },
  non_functional_requirements: {
    type: "array",
    items: obj({ category: str, requirement: str, status: { type: "string", enum: ["stated", "missing-default-proposed"] } }),
  },
  integrations: { type: "array", items: obj({ name: str, purpose: str, notes: str }) },
  constraints: strArr,
  assumptions: strArr,
  ambiguities: strArr,
  questions: {
    type: "array",
    items: obj({
      id: str,
      question: str,
      why_it_matters: str,
      default_assumption: str,
      blocking: { type: "boolean" },
      owner_role: str,
    }),
  },
  optional_specialists: {
    type: "array",
    items: { type: "string", enum: ["frontend-mobile-lead", "integration-lead", "ai-ml-lead"] },
  },
});

export const WORK_TYPES = [
  "scaffold_crud_ui", "business_logic", "complex_logic", "integration", "data_migration", "infra_devops",
  "test_automation", "qa_manual", "code_review", "debug_stabilise", "security_compliance", "design_ux", "docs", "pm_comms", "external",
] as const;
const workType = { type: "string", enum: [...WORK_TYPES] } as const;
export const TIERS = ["mvp", "full", "optional"] as const;
export const AI_CLASSES = ["A", "B", "C", "D"] as const;
const aiClass = { type: "string", enum: [...AI_CLASSES] } as const;
const clarity = { type: "string", enum: ["clear", "partial", "vague"] } as const;
const tier = { type: "string", enum: [...TIERS] } as const;

const workItem = obj({
  id: str,
  area: str,
  title: str,
  description: str,
  role: str,
  work_type: workType,
  depends_on: strArr,
  best: num,
  likely: num,
  worst: num,
});

const risk = obj({
  title: str,
  description: str,
  category: str,
  likelihood: { type: "integer", minimum: 1, maximum: 5 },
  impact: { type: "integer", minimum: 1, maximum: 5 },
  mitigation: str,
  is_blocker: { type: "boolean" },
  owner: str,
  needed_by: str,
});

const decision = obj({ title: str, context: str, decision: str, alternatives: str, consequences: str, revisit_when: str });

export const specialistSchema = obj({
  headline: str,
  section_markdown: str,
  decisions: { type: "array", items: decision },
  work_items: { type: "array", items: workItem },
  risks: { type: "array", items: risk },
  assumptions: strArr,
  open_questions: strArr,
  notes_for_other_roles: { type: "array", items: obj({ role: str, note: str }) },
});

export const consolidationSchema = obj({
  wbs: {
    type: "array",
    items: obj({ id: str, area: str, title: str, description: str, role: str, work_type: workType, ai_class: aiClass, spec_clarity: clarity, tier, depends_on: strArr, source_roles: strArr }),
  },
  conflicts: { type: "array", items: obj({ topic: str, positions: str, recommendation: str }) },
  gaps_added: strArr,
  sequencing_notes: str,
});

const estItem = obj({ id: str, best: num, likely: num, worst: num, rationale: str });
export const estimateSchema = obj({
  items: { type: "array", items: estItem },
  added_items: { type: "array", items: obj({ id: str, area: str, title: str, role: str, work_type: workType, best: num, likely: num, worst: num, rationale: str }) },
  overheads: { type: "array", items: obj({ name: str, percent: num, work_type: workType, rationale: str }) },
  calibration_note: str,
  biggest_uncertainties: strArr,
});

export const reconcileSchema = obj({
  items: { type: "array", items: obj({ id: str, area: str, title: str, role: str, work_type: workType, best: num, likely: num, worst: num, rationale: str }) },
  overheads: { type: "array", items: obj({ name: str, percent: num, work_type: workType, rationale: str }) },
  method_note: str,
});

export const RELEASE_TYPES = ["live_all", "live_pilot", "shadow"] as const;
export const slicingSchema = obj({
  slices: {
    type: "array",
    items: obj({
      id: str,
      name: str,
      outcome: str,
      users: str,
      release_type: { type: "string", enum: [...RELEASE_TYPES] },
      learning_goal: str,
      success_signal: str,
      item_ids: strArr,
      reorderable: { type: "boolean" },
      client_decisions: { type: "array", items: obj({ decision: str, needed_by: str }) },
      why_here: str,
    }),
  },
  backlog: { type: "array", items: obj({ item_id: str, reason: str }) },
  slicing_notes_md: str,
  client_message_md: str,
});

export const redTeamSchema = obj({
  verdict: str,
  pre_mortem: { type: "array", items: obj({ reason: str, early_warning: str, mitigation: str }) },
  showstoppers: strArr,
  blockers: { type: "array", items: risk },
  risks: { type: "array", items: risk },
  hidden_assumptions: { type: "array", items: obj({ assumption: str, if_wrong: str, impact_hours: num }) },
  estimate_challenges: { type: "array", items: obj({ item_id: str, issue: str, best: num, likely: num, worst: num }) },
  missing_work: { type: "array", items: obj({ area: str, title: str, role: str, work_type: workType, best: num, likely: num, worst: num, why: str }) },
  ai_optimism_flags: { type: "array", items: obj({ item_id: str, issue: str, suggested_work_type: str, suggested_ai_class: aiClass }) },
  scope_creep_vectors: strArr,
  slicing_challenges: { type: "array", items: obj({ slice_id: str, issue: str, suggestion: str }) },
});

const optional = <T extends { required: string[] }>(schema: T, keys: string[]): T => ({ ...schema, required: schema.required.filter((k) => !keys.includes(k)) });

export const rulingsSchema = optional(obj({
  title: str,
  executive_summary_md: str,
  recommended_approach_md: str,
  decisions: { type: "array", items: decision },
  conflicts_resolved: { type: "array", items: obj({ topic: str, ruling: str, sided_with: str }) },
  estimate_adjustments: { type: "array", items: obj({ item_id: str, best: num, likely: num, worst: num, reason: str }) },
  new_items: { type: "array", items: obj({ id: str, area: str, title: str, role: str, work_type: workType, ai_class: aiClass, tier, best: num, likely: num, worst: num, rationale: str }) },
  work_type_corrections: { type: "array", items: obj({ item_id: str, work_type: workType, ai_class: aiClass, reason: str }) },
  tier_corrections: { type: "array", items: obj({ item_id: str, tier, reason: str }) },
  mvp_definition_md: str,
  slice1_definition_md: str,
  slicing_ruling_md: str,
  slice_assignments: { type: "array", items: obj({ item_id: str, slice_id: str, reason: str }) },
  client_pricing_note_md: str,
  final_risks: { type: "array", items: risk },
  open_questions: strArr,
  assumptions: strArr,
  not_in_scope: strArr,
  minority_report: { type: "array", items: obj({ view: str, held_by: str, why_overruled: str }) },
  readiness: obj({
    verdict: { type: "string", enum: ["ready", "conditional", "not_ready"] },
    summary: str,
    conditions: { type: "array", items: obj({ condition: str, type: { type: "string", enum: ["blocking", "advisory"] }, owner: str }) },
  }),
  confidence: obj({ level: { type: "string", enum: ["low", "medium", "high"] }, reason: str }),
  editor_briefs: obj({ design: str, build: str, operations: str }),
}), ["mvp_definition_md"]); // slice1_definition_md replaces it; kept for older runs

export const SECTION_GROUPS = {
  design: ["architecture_md", "data_md", "api_and_backend_md"],
  build: ["client_apps_md", "integrations_md", "quality_md", "ai_md"],
  operations: ["security_md", "platform_md", "delivery_plan_md", "team_md"],
} as const;
export const sectionsSchema = (group: keyof typeof SECTION_GROUPS) => obj(Object.fromEntries(SECTION_GROUPS[group].map((k) => [k, str])));


// ---------------------------------------------------------------- AI-native estimation (module level, agency hours)
// Specialists contribute design and the non-obvious work in their area, never hours.
export const specialistNativeSchema = obj({
  headline: str,
  section_markdown: str,
  decisions: { type: "array", items: decision },
  work_items: { type: "array", items: obj({ id: str, title: str, description: str, role: str, work_type: workType, module_hint: str }) },
  risks: { type: "array", items: risk },
  assumptions: strArr,
  open_questions: strArr,
  notes_for_other_roles: { type: "array", items: obj({ role: str, note: str }) },
});

export const modulePlanSchema = obj({
  wbs: {
    type: "array",
    items: obj({
      id: str, area: str, title: str, description: str, includes: strArr, role: str, work_type: workType, ai_class: aiClass,
      spec_clarity: clarity, tier, human_bound: str, depends_on: strArr, source_roles: strArr,
    }),
  },
  conflicts: { type: "array", items: obj({ topic: str, positions: str, recommendation: str }) },
  gaps_added: strArr,
  sequencing_notes: str,
});

const subtask = obj({ title: str, kind: { type: "string", enum: ["generative", "investigative", "operational"] }, risk: { type: "string", enum: ["low", "normal", "high"] }, low: num, high: num });
const subtasks = { type: "array", items: subtask } as const;
const nativeItem = obj({ id: str, subtasks, best: num, likely: num, worst: num, rationale: str });
export const estimateNativeSchema = obj({
  items: { type: "array", items: nativeItem },
  added_items: {
    type: "array",
    items: obj({ id: str, area: str, title: str, role: str, work_type: workType, tier, subtasks, best: num, likely: num, worst: num, rationale: str }),
  },
  sanity_note: str,
  calibration_note: str,
  biggest_uncertainties: strArr,
});

export const reconcileNativeSchema = obj({
  items: {
    type: "array",
    items: obj({ id: str, area: str, title: str, role: str, work_type: workType, subtasks, best: num, likely: num, worst: num, rationale: str }),
  },
  method_note: str,
});

export const redTeamNativeSchema = obj({
  verdict: str,
  pre_mortem: { type: "array", items: obj({ reason: str, early_warning: str, mitigation: str }) },
  showstoppers: strArr,
  blockers: { type: "array", items: risk },
  risks: { type: "array", items: risk },
  hidden_assumptions: { type: "array", items: obj({ assumption: str, if_wrong: str, impact_hours: num }) },
  estimate_challenges: { type: "array", items: obj({ item_id: str, direction: { type: "string", enum: ["up", "down"] }, issue: str, best: num, likely: num, worst: num }) },
  missing_work: { type: "array", items: obj({ area: str, title: str, role: str, work_type: workType, best: num, likely: num, worst: num, why: str }) },
  ai_optimism_flags: { type: "array", items: obj({ item_id: str, direction: { type: "string", enum: ["too_optimistic", "too_padded"] }, issue: str, suggested_work_type: str, suggested_ai_class: aiClass }) },
  scope_creep_vectors: strArr,
  slicing_challenges: { type: "array", items: obj({ slice_id: str, issue: str, suggestion: str }) },
});

export const rulingsNativeSchema = {
  ...rulingsSchema,
  properties: {
    ...rulingsSchema.properties,
    estimate_adjustments: { type: "array", items: obj({ item_id: str, best: num, likely: num, worst: num, reason: str }) },
    new_items: { type: "array", items: obj({ id: str, area: str, title: str, role: str, work_type: workType, ai_class: aiClass, tier, best: num, likely: num, worst: num, rationale: str }) },
  },
};
