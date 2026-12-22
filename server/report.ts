// Turns the panel's structured outputs into the final report: PERT maths, totals, Delphi spread, markdown export.
import { readOut, writeOut, type Run } from "./store.js";
import { getSettings, referenceFactor } from "./council.js";
import { pickBaseItems, finalizeSlices, sliceMetrics, type Rolled } from "./slices.js";
import { multiplierFor, guessWorkType, guessClass, adjustForClass, speedupFor, VERIFY_SHARE, AI_CLASS_LABEL, WORK_TYPE_LABEL, MODE_LABEL, type Multiplier, type AiClass } from "./aimodel.js";

export interface FinalItem {
  id: string;
  area: string;
  title: string;
  role: string;
  best: number;
  likely: number;
  worst: number;
  expected: number;
  sigma: number;
  rationale: string;
  adjusted?: string;
  delphi?: { estimator: string; expected: number }[];
  spread?: number;
  workType: string;
  aiClass: AiClass;
  specClarity: string;
  /** Traditional hours minus AI-assisted hours before the project-level realisation factor. */
  saving?: number;
  tier: "mvp" | "full" | "optional";
  /** Items this one depends on, from the work breakdown (empty for items added by estimators or the chair). */
  dependsOn: string[];
  multiplier?: Multiplier;
  /** The panel's traditional (no-AI) three-point estimate, before AI conversion. */
  trad?: { best: number; likely: number; worst: number; expected: number; sigma: number };
  /** AI-native: traditional ÷ agency expected hours. */
  speedup?: number;
  /** AI-native: the module's subtasks (piloting hours). */
  subtasks?: { title: string; kind: string; risk?: string; low: number; high: number }[];
  humanBound?: string;
  includes?: string[];
}

const pert = (b: number, m: number, w: number) => {
  const lo = Math.max(0, Math.min(b, m, w));
  const hi = Math.max(b, m, w);
  const mid = Math.min(Math.max(m, lo), hi);
  // best/worst are elicited as ~P10/P90, so σ ≈ (P90 − P10) / 2.56 (not the classic /6, which assumes P0/P100).
  return { best: lo, likely: mid, worst: hi, expected: (lo + 4 * mid + hi) / 6, sigma: (hi - lo) / 2.56 };
};
const r1 = (n: number) => Math.round(n * 10) / 10;

export function buildReport(run: Run) {
  return run.method === "native" ? buildNativeReport(run) : buildLegacyReport(run);
}

function buildLegacyReport(run: Run) {
  const settings = getSettings();
  const intake = readOut(run.id, "intake");
  const consolidation = readOut(run.id, "consolidation");
  const reconcile = readOut(run.id, "reconcile");
  const redteam = readOut(run.id, "redteam");
  const rulings = readOut(run.id, "synthesis");
  const synthesis = rulings
    ? { ...rulings, ...(readOut(run.id, "sections-design") ?? {}), ...(readOut(run.id, "sections-build") ?? {}), ...(readOut(run.id, "sections-operations") ?? {}) }
    : null;
  const estimatorKeys = Object.keys(run.agents).filter((k) => run.agents[k].phase === "estimation");
  const estimates = estimatorKeys.map((k) => ({ key: k, title: run.agents[k].title, data: readOut(run.id, "estimate-" + k) })).filter((e) => e.data);

  const wbsById = new Map<string, any>((consolidation?.wbs ?? []).map((w: any) => [w.id, w]));

  // Base items: reconciled set, else a single estimator's numbers merged onto the WBS.
  const fromReconcile = !!reconcile?.items?.length;
  const base: any[] = pickBaseItems(reconcile, estimates[0]?.data).map((it: any) => (fromReconcile ? it : { ...wbsById.get(it.id), ...it }));
  const overheads: { name: string; percent: number; rationale: string }[] = fromReconcile || !estimates[0] ? reconcile?.overheads ?? [] : estimates[0].data.overheads ?? [];

  const mode = settings.deliveryMode;
  const typeFix = new Map<string, string>((synthesis?.work_type_corrections ?? []).map((c: any) => [c.item_id, c.work_type]));
  const classFix = new Map<string, string>((synthesis?.work_type_corrections ?? []).filter((c: any) => c.ai_class).map((c: any) => [c.item_id, c.ai_class]));
  const aiOn = mode !== "traditional";
  const R = settings.aiRealisation;
  // Per-item AI hours use the median realisation; the uncertainty of R is added once, fully correlated, at roll-up.
  const realise = (trad: number, ai: number) => trad - R.p50 * (trad - ai);
  const convert = (id: string, raw: { best: number; likely: number; worst: number }, type: string, cls: AiClass, clarity: string) => {
    const trad = pert(+raw.best || 0, +raw.likely || 0, +raw.worst || 0);
    const m = aiOn ? adjustForClass(multiplierFor(mode, type, settings.aiOverrides), cls, clarity) : multiplierFor(mode, type);
    // Scale the item's own three-point range by the typical multiplier. Applying "high" to an already-P90 worst case
    // would compound the tail and inflate the expected value. The multiplier's low–high range is uncertainty about
    // the multiplier itself: it's added as independent per-item spread, not to the expectation.
    const raw_ai = pert(trad.best * m.typical, trad.likely * m.typical, trad.worst * m.typical);
    const ai = aiOn ? pert(realise(trad.best, raw_ai.best), realise(trad.likely, raw_ai.likely), realise(trad.worst, raw_ai.worst)) : raw_ai;
    const multSigma = aiOn ? (trad.expected * (m.high - m.low)) / 2.56 : 0;
    return { ...ai, sigma: Math.sqrt(ai.sigma ** 2 + multSigma ** 2), trad, multiplier: m, workType: type, aiClass: cls, specClarity: clarity, saving: aiOn ? trad.expected - raw_ai.expected : 0 };
  };
  const items = new Map<string, FinalItem>();
  const tierFix = new Map<string, string>((synthesis?.tier_corrections ?? []).map((c: any) => [c.item_id, c.tier]));
  const tierOf = (it: any, w: any): FinalItem["tier"] => (tierFix.get(it.id) ?? it.tier ?? w.tier ?? "full") as FinalItem["tier"];
  const typeOf = (it: any, w: any) => typeFix.get(it.id) ?? it.work_type ?? w.work_type ?? guessWorkType(it.title ?? w.title, it.area ?? w.area, it.role ?? w.role);
  const classOf = (it: any, w: any, type: string): AiClass => (classFix.get(it.id) ?? it.ai_class ?? w.ai_class ?? guessClass(type)) as AiClass;
  const clarityOf = (it: any, w: any) => it.spec_clarity ?? w.spec_clarity ?? "clear";
  for (const it of base) {
    const w = wbsById.get(it.id) ?? {};
    const type = typeOf(it, w);
    items.set(it.id, { id: it.id, area: it.area ?? w.area ?? "General", title: it.title ?? w.title ?? it.id, role: it.role ?? w.role ?? "", rationale: it.rationale ?? "", tier: tierOf(it, w), dependsOn: Array.isArray(w.depends_on) ? w.depends_on.map(String) : [], ...convert(it.id, it, type, classOf(it, w, type), clarityOf(it, w)) });
  }
  // Chair's rulings on red-team challenges (numbers are traditional hours).
  for (const a of synthesis?.estimate_adjustments ?? []) {
    const cur = items.get(a.item_id);
    if (!cur) continue;
    items.set(a.item_id, { ...cur, ...convert(cur.id, a, cur.workType, cur.aiClass, cur.specClarity), adjusted: a.reason });
  }
  for (const [id, t] of tierFix) {
    const cur = items.get(id);
    if (cur) cur.tier = t as FinalItem["tier"];
  }
  for (const n of synthesis?.new_items ?? []) {
    if (items.has(n.id)) continue;
    items.set(n.id, { id: n.id, area: n.area, title: n.title, role: n.role, rationale: n.rationale, adjusted: "Added by chair", tier: tierOf(n, {}), dependsOn: [], ...(() => { const t = n.work_type ?? guessWorkType(n.title, n.area, n.role); return convert(n.id, n, t, (n.ai_class ?? guessClass(t)) as AiClass, "clear"); })() });
  }
  // Delphi agreement per item.
  for (const it of items.values()) {
    const views = estimates
      .map((e) => {
        const x = (e.data.items ?? []).find((i: any) => i.id === it.id) ?? (e.data.added_items ?? []).find((i: any) => i.id === it.id);
        return x ? { estimator: e.title, expected: r1(pert(+x.best, +x.likely, +x.worst).expected) } : null;
      })
      .filter(Boolean) as { estimator: string; expected: number }[];
    if (views.length > 1) {
      it.delphi = views;
      const ex = views.map((v) => v.expected).filter((v) => v > 0);
      it.spread = ex.length > 1 ? r1(Math.max(...ex) / Math.min(...ex)) : 1;
    }
  }

  const list = [...items.values()];
  const rho = settings.correlation;
  const ref = referenceFactor(settings);
  const sigR = (R.p90 - R.p10) / 2.56;
  const roll = (useAi: boolean, subset: FinalItem[] = list) => {
    const pick = (i: FinalItem) => (useAi ? i : i.trad!);
    const dev = subset.reduce((s, i) => s + pick(i).expected, 0);
    const sumSigma = subset.reduce((s, i) => s + pick(i).sigma, 0);
    const sumVar = subset.reduce((s, i) => s + pick(i).sigma ** 2, 0);
    let variance = (1 - rho) * sumVar + rho * sumSigma ** 2;
    // Overheads are % of *traditional* development hours, then converted by their own work type,
    // so PM/client time doesn't shrink just because coding got faster.
    const tradDev = subset.reduce((s, i) => s + i.trad!.expected, 0);
    const ohMult = (t: string) => (useAi ? realise(1, multiplierFor(mode, t, settings.aiOverrides).typical) : 1);
    const oh = overheads.reduce((s, o: any) => s + ((+o.percent || 0) / 100) * tradDev * ohMult(o.work_type ?? guessWorkType(o.name)), 0);
    // Work that AI-assisted delivery itself adds (practice.md §6.2.3).
    let added = { spec: 0, hardening: 0, security: 0 };
    let saving = 0;
    if (useAi && aiOn) {
      const ab = subset.filter((i) => i.aiClass === "A" || i.aiClass === "B");
      // Only work nothing else models: writing specs, acceptance criteria and agent context (CLAUDE.md, skills).
      // Review, rework, debugging and security are already priced by their own work types (code_review ×1.3,
      // debug_stabilise, security_compliance) — adding hardening/security uplifts here would double-count.
      added = { spec: 0.04 * ab.reduce((s, i) => s + i.trad!.expected, 0), hardening: 0, security: 0 };
      saving = subset.reduce((s, i) => s + i.saving!, 0);
      // If AI under- or over-delivers, it does so on every item at once: add the realisation uncertainty fully correlated.
      variance += (sigR * saving) ** 2;
    }
    const addedTotal = added.spec + added.hardening + added.security;
    const base = dev + oh + addedTotal;
    const devSigma = Math.sqrt(variance);
    const scale = dev ? (dev + oh + addedTotal) / dev : 1;
    const expected = base * ref.factor;
    const sigma = devSigma * Math.max(1, scale) * ref.factor;
    const p = (z: number) => r1(expected + z * sigma);
    const verify = useAi && aiOn
      ? subset.reduce((s, i) => s + i.expected * Math.min(0.7, VERIFY_SHARE[i.aiClass] + (i.workType === "security_compliance" ? 0.1 : 0)), 0)
        + subset.filter((i) => i.workType === "code_review").reduce((s, i) => s + i.expected * (1 - VERIFY_SHARE[i.aiClass]), 0)
      : 0;
    const incompressible = subset.filter((i) => i.aiClass === "D").reduce((s, i) => s + pick(i).expected, 0) + oh * (useAi ? 0.6 : 0.6);
    return {
      dev: r1(dev), devSigma: r1(devSigma), overheadHours: r1(oh), added: { spec: r1(added.spec), hardening: r1(added.hardening), security: r1(added.security) },
      expected: r1(expected), sigma, p50: p(0), p80: p(0.8416), p90: p(1.2816), low: r1(Math.max(0, expected - 1.2816 * sigma)),
      refHours: r1(base * (ref.factor - 1)), verify: r1(verify * ref.factor), incompressible: r1(incompressible * ref.factor), saving: r1(saving),
    };
  };
  const ai = roll(true);
  const trad = roll(false);
  const scenario = (tiers: string[], label: string) => {
    const sub = list.filter((i) => tiers.includes(i.tier));
    if (!sub.length) return null;
    const a = roll(true, sub);
    const t = roll(false, sub);
    return { label, tiers, items: sub.length, p50: a.p50, p80: a.p80, p90: a.p90, tradP50: t.p50, tradP80: t.p80 };
  };
  const scenarios = [
    scenario(["mvp"], "MVP"),
    scenario(["mvp", "full"], "Full scope"),
    scenario(["mvp", "full", "optional"], "Everything incl. optional"),
  ].filter(Boolean);
  // Saving as a range across the realisation band (never a single number).
  const savingAt = (r: number) => {
    const tradTotal = trad.expected;
    if (!tradTotal || !aiOn) return 0;
    const aiTotal = ai.expected + (R.p50 - r) * ai.saving * ref.factor;
    return r1((1 - aiTotal / tradTotal) * 100);
  };
  const savingRange = { low: savingAt(R.p10), typical: savingAt(R.p50), high: savingAt(R.p90) };
  const warnings: string[] = [];
  if (aiOn && savingRange.typical > 50) warnings.push(`The modelled AI saving (${savingRange.typical}%) is above every published project-level measurement (roughly 0–35%). Don't commit to it without calibration data from your own AI-built projects.`);
  if (mode === "ai_agentic" && savingRange.typical < 10) warnings.push(`The modelled AI saving is under 10% in agentic mode. Check whether too many items are typed human-led (class C) or not compressible (class D).`);
  // Release slices (runs from before the slicing step have no out/slicing.json and keep the MVP view).
  const slicingOut = readOut(run.id, "slicing");
  let slicing: any = undefined;
  if (slicingOut) {
    const deps = new Map(list.map((i) => [i.id, i.dependsOn ?? []]));
    const final = finalizeSlices(slicingOut, synthesis?.slice_assignments, list.map((i) => i.id), deps);
    const byId = new Map(list.map((i) => [i.id, i]));
    const rollIds = (ids: string[]): Rolled => { const x = roll(true, ids.map((id) => byId.get(id)!).filter(Boolean)); return { dev: x.dev, expected: x.expected, p50: x.p50, p80: x.p80 }; };
    const metrics = sliceMetrics(final, rollIds, {
      releaseFixedHours: settings.releaseFixedHours, releasePct: settings.releasePct, refFactor: ref.factor,
      teamSize: settings.teamSize, focusedHoursPerWeek: settings.focusedHoursPerWeek, slice1MaxShare: settings.slice1MaxShare,
    });
    const numbers = new Map(metrics.slices.map((m) => [m.id, m]));
    const challenges = redteam ? redteam.slicing_challenges : undefined;
    slicing = {
      slices: final.slices.map((s) => ({ ...s, ...numbers.get(s.id)! })),
      backlog: final.backlog,
      backlogHours: final.backlog.length ? rollIds(final.backlog.map((b) => b.itemId)).p50 : 0,
      unassigned: final.unassigned,
      unassignedHours: final.unassigned.length ? rollIds(final.unassigned).p50 : 0,
      issues: final.issues,
      chairMoves: final.chairMoves,
      firstUsers: metrics.firstUsers,
      allSlices: metrics.allSlices,
      slicingCost: metrics.slicingCost,
      capacity: metrics.capacity,
      release: metrics.release,
      warnings: [
        ...metrics.warnings,
        ...(redteam && !Array.isArray(challenges) ? ["The red team ran before slicing existed for this review, so it didn't check the slice plan."] : []),
        ...(synthesis && !Array.isArray(synthesis.slice_assignments) ? ["The chair ruled before slicing existed for this review, so it didn't rule on the slices or place its new items in them."] : []),
        ...(run.estimatedBeforeSlicing ? ["This review started before release slicing existed. Its estimates were made under rules that allowed release work inside items and overheads, so the per-slice release work may be partly counted twice."] : []),
      ],
      notesMd: slicingOut.slicing_notes_md ?? "",
      clientMessageMd: slicingOut.client_message_md ?? "",
      rulingMd: synthesis?.slicing_ruling_md ?? "",
      challenges: Array.isArray(challenges) ? challenges : [],
    };
  }
  const mvpSc = scenarios.find((x: any) => x?.label === "MVP") as any;
  const fullSc = scenarios.find((x: any) => x?.label === "Full scope") as any;
  if (!slicing && mvpSc && fullSc && mvpSc.p50 / fullSc.p50 > 0.65) warnings.push(`The MVP is ${Math.round((mvpSc.p50 / fullSc.p50) * 100)}% of the full scope's hours. That isn't minimal. Consider moving secondary journeys, roles, reports and polish out of the MVP before presenting it.`);
  const vague = list.filter((i) => i.specClarity === "vague").length;
  if (aiOn && vague / Math.max(1, list.length) > 0.2) warnings.push(`${vague} of ${list.length} items have vague specs. Agents amplify ambiguity; tighten the spec (paid discovery) before a fixed bid.`);
  const classMix: Record<string, { label: string; trad: number; ai: number; items: number }> = {};
  for (const i of list) {
    const c = (classMix[i.aiClass] ??= { label: AI_CLASS_LABEL[i.aiClass] ?? i.aiClass, trad: 0, ai: 0, items: 0 });
    c.trad += i.trad!.expected; c.ai += i.expected; c.items++;
  }
  const engineerMonths = ai.expected / 140;
  const toolingCost = aiOn ? Math.round(engineerMonths * settings.aiToolingPerMonth) : 0;

  const devExpected = ai.dev;
  const ohPct = overheads.reduce((s, o) => s + (+o.percent || 0), 0) / 100;
  const factor = devExpected ? ai.expected / devExpected : 1;
  const byType: Record<string, { trad: number; ai: number; label: string; multiplier: number }> = {};
  for (const i of list) {
    const b = (byType[i.workType] ??= { trad: 0, ai: 0, label: WORK_TYPE_LABEL[i.workType as keyof typeof WORK_TYPE_LABEL] ?? i.workType, multiplier: i.multiplier!.typical });
    b.trad += i.trad!.expected;
    b.ai += i.expected;
  }

  const byRole: Record<string, number> = {};
  const byArea: Record<string, number> = {};
  for (const i of list) {
    byRole[i.role || "Unassigned"] = (byRole[i.role || "Unassigned"] ?? 0) + i.expected;
    byArea[i.area || "General"] = (byArea[i.area || "General"] ?? 0) + i.expected;
  }
  const rateFor = (role: string) => settings.roleRates[role] ?? settings.defaultRate;
  const devCost = list.reduce((s, i) => s + i.expected * rateFor(i.role), 0);
  const blendedRate = devExpected ? devCost / devExpected : settings.defaultRate;

  const risks = [...(synthesis?.final_risks ?? [])];
  const blockers = risks.filter((r: any) => r.is_blocker);

  const rel = slicing?.slicingCost.hours ?? 0;
  // The traditional reference gets its own release lines, sized on traditional build hours.
  const byIdAll = new Map(list.map((i) => [i.id, i]));
  const relTrad = slicing
    ? r1(slicing.slices.reduce((sum: number, x: any) => sum + r1((settings.releaseFixedHours + (settings.releasePct / 100) * roll(false, x.itemIds.map((id: string) => byIdAll.get(id)!).filter(Boolean)).dev) * ref.factor), 0))
    : 0;
  const report = {
    generatedAt: Date.now(),
    title: intake?.project_title || synthesis?.title || run.title,
    intake,
    synthesis,
    redteam,
    consolidation,
    slicing,
    items: list,
    overheads,
    totals: {
      mode,
      modeLabel: MODE_LABEL[mode],
      devExpected: r1(devExpected),
      devSigma: ai.devSigma,
      overheadPct: r1(ohPct * 100),
      overheadHours: ai.overheadHours,
      aiAddedHours: r1(ai.added.spec + ai.added.hardening + ai.added.security),
      referenceFactor: ref.factor,
      referenceSource: ref.source,
      referenceHours: ai.refHours,
      // With release slices, the per-slice release work is real effort, so it is part of the headline numbers (and the price).
      releaseHours: rel,
      expected: r1(ai.expected + rel),
      p50: r1(ai.p50 + rel),
      p80: r1(ai.p80 + rel),
      p90: r1(ai.p90 + rel),
      low: r1(ai.low + rel),
      traditional: { dev: trad.dev, overheadHours: trad.overheadHours, p50: r1(trad.p50 + relTrad), p80: r1(trad.p80 + relTrad), p90: r1(trad.p90 + relTrad), incompressible: trad.incompressible, releaseHours: relTrad },
      scenarios,
      typeLabels: WORK_TYPE_LABEL,
      aiSavingPct: savingRange.typical,
      savingRange,
      aiAdded: ai.added,
      verifyHours: ai.verify,
      incompressibleHours: ai.incompressible,
      realisation: R,
      classMix: Object.fromEntries(Object.entries(classMix).sort().map(([k, v]) => [k, { ...v, trad: r1(v.trad), ai: r1(v.ai) }])),
      toolingCost,
      warnings,
      byType: Object.fromEntries(Object.entries(byType).sort((a, b) => b[1].trad - a[1].trad).map(([k, v]) => [k, { ...v, trad: r1(v.trad), ai: r1(v.ai) }])),
      itemCount: list.length,
      byRole: Object.fromEntries(Object.entries(byRole).map(([k, v]) => [k, r1(v * factor)])),
      byArea: Object.fromEntries(Object.entries(byArea).map(([k, v]) => [k, r1(v)])),
      currency: settings.currency,
      blendedRate: r1(blendedRate),
      costP50: blendedRate ? Math.round((ai.p50 + rel) * blendedRate) : null,
      costP80: blendedRate ? Math.round((ai.p80 + rel) * blendedRate) : null,
      correlation: rho,
      estimators: estimates.map((e) => e.title),
    },
    risks,
    blockers,
  };
  writeOut(run.id, "report", report);
  return report;
}

// ---------------------------------------------------------------- AI-native report (module level, agency hours)
function buildNativeReport(run: Run) {
  const settings = getSettings();
  const intake = readOut(run.id, "intake");
  const consolidation = readOut(run.id, "consolidation");
  const reconcile = readOut(run.id, "reconcile");
  const redteam = readOut(run.id, "redteam");
  const rulings = readOut(run.id, "synthesis");
  const synthesis = rulings
    ? { ...rulings, ...(readOut(run.id, "sections-design") ?? {}), ...(readOut(run.id, "sections-build") ?? {}), ...(readOut(run.id, "sections-operations") ?? {}) }
    : null;
  const estimatorKeys = Object.keys(run.agents).filter((k) => run.agents[k].phase === "estimation");
  const estimates = estimatorKeys.map((k) => ({ key: k, title: run.agents[k].title, data: readOut(run.id, "estimate-" + k) })).filter((e) => e.data);
  const wbsById = new Map<string, any>((consolidation?.wbs ?? []).map((w: any) => [w.id, w]));

  const fromReconcile = !!reconcile?.items?.length;
  const base: any[] = pickBaseItems(reconcile, estimates[0]?.data).map((it: any) => (fromReconcile ? it : { ...wbsById.get(it.id), ...it }));
  const typeFix = new Map<string, string>((synthesis?.work_type_corrections ?? []).map((c: any) => [c.item_id, c.work_type]));
  const classFix = new Map<string, string>((synthesis?.work_type_corrections ?? []).filter((c: any) => c.ai_class).map((c: any) => [c.item_id, c.ai_class]));
  const tierFix = new Map<string, string>((synthesis?.tier_corrections ?? []).map((c: any) => [c.item_id, c.tier]));

  // Hours are piloting hours from the start: no conversion, no reference team.
  const make = (raw: any, w: any) => {
    const ag = pert(+raw.best || 0, +raw.likely || 0, +raw.worst || 0);
    const st = Array.isArray(raw.subtasks) ? raw.subtasks : Array.isArray(w.subtasks) ? w.subtasks : undefined;
    return {
      ...ag,
      subtasks: st?.map((x: any) => ({ title: String(x.title ?? ""), kind: String(x.kind ?? "generative"), risk: x.risk ? String(x.risk) : undefined, low: +x.low || 0, high: +x.high || 0 })),
    };
  };
  const items = new Map<string, FinalItem>();
  const typeOf = (it: any, w: any) => typeFix.get(it.id) ?? it.work_type ?? w.work_type ?? guessWorkType(it.title ?? w.title, it.area ?? w.area, it.role ?? w.role);
  for (const it of base) {
    const w = wbsById.get(it.id) ?? {};
    const type = typeOf(it, w);
    items.set(it.id, {
      id: it.id, area: it.area ?? w.area ?? "General", title: it.title ?? w.title ?? it.id, role: it.role ?? w.role ?? "", rationale: it.rationale ?? "",
      tier: (tierFix.get(it.id) ?? it.tier ?? w.tier ?? "full") as FinalItem["tier"], workType: type,
      aiClass: (classFix.get(it.id) ?? it.ai_class ?? w.ai_class ?? guessClass(type)) as AiClass, specClarity: it.spec_clarity ?? w.spec_clarity ?? "clear",
      humanBound: w.human_bound, includes: w.includes, dependsOn: Array.isArray(w.depends_on) ? w.depends_on.map(String) : [], ...make(it, w),
    });
  }
  for (const a of synthesis?.estimate_adjustments ?? []) {
    const cur = items.get(a.item_id);
    if (!cur) continue;
    items.set(a.item_id, { ...cur, ...make({ ...a, subtasks: cur.subtasks }, {}), adjusted: a.reason });
  }
  for (const n of synthesis?.new_items ?? []) {
    if (items.has(n.id)) continue;
    const t = n.work_type ?? guessWorkType(n.title, n.area, n.role);
    items.set(n.id, { id: n.id, area: n.area, title: n.title, role: n.role, rationale: n.rationale, adjusted: "Added by chair", tier: (tierFix.get(n.id) ?? n.tier ?? "full") as FinalItem["tier"], dependsOn: [], workType: t, aiClass: (n.ai_class ?? guessClass(t)) as AiClass, specClarity: "clear", ...make(n, {}) });
  }
  for (const [id, t] of tierFix) { const cur = items.get(id); if (cur) cur.tier = t as FinalItem["tier"]; }
  for (const it of items.values()) {
    const views = estimates
      .map((e) => {
        const x = (e.data.items ?? []).find((i: any) => i.id === it.id) ?? (e.data.added_items ?? []).find((i: any) => i.id === it.id);
        return x ? { estimator: e.title, expected: r1(pert(+x.best, +x.likely, +x.worst).expected) } : null;
      })
      .filter(Boolean) as { estimator: string; expected: number }[];
    if (views.length > 1) {
      it.delphi = views;
      const ex = views.map((v) => v.expected).filter((v) => v > 0);
      it.spread = ex.length > 1 ? r1(Math.max(...ex) / Math.min(...ex)) : 1;
    }
  }

  const list = [...items.values()];
  const slicingOut = readOut(run.id, "slicing");
  const finalSlices = slicingOut
    ? finalizeSlices(slicingOut, synthesis?.slice_assignments, list.map((i) => i.id), new Map(list.map((i) => [i.id, i.dependsOn ?? []])))
    : null;
  const backlogIds = new Set(finalSlices?.backlog.map((x) => x.itemId) ?? []);
  // The headline prices what the client will get: modules in release slices (and any left unplaced),
  // or, without slices, every non-optional module. Options and backlog are shown separately.
  const core = finalSlices ? list.filter((i) => !backlogIds.has(i.id)) : list.filter((i) => i.tier !== "optional");
  const extras = list.filter((i) => !core.includes(i));
  const rho = settings.correlation;
  const ref = referenceFactor(settings);
  const roll = (subset: FinalItem[] = core) => {
    const dev = subset.reduce((s, i) => s + i.expected, 0);
    const sumSigma = subset.reduce((s, i) => s + i.sigma, 0);
    const sumVar = subset.reduce((s, i) => s + i.sigma ** 2, 0);
    const sigma = Math.sqrt((1 - rho) * sumVar + rho * sumSigma ** 2) * ref.factor;
    const expected = dev * ref.factor;
    const p = (z: number) => r1(expected + z * sigma);
    return { dev: r1(dev), devSigma: r1(sigma), expected: r1(expected), sigma, p50: p(0), p80: p(0.8416), p90: p(1.2816), low: r1(Math.max(0, expected - 1.2816 * sigma)), refHours: r1(dev * (ref.factor - 1)) };
  };
  const head = roll();
  // Where the hours go: each module's expected hours split by its subtasks' kinds (midpoint-weighted).
  const split: Record<string, number> = { generative: 0, investigative: 0, operational: 0 };
  for (const i of core) {
    const st = i.subtasks ?? [];
    const tot = st.reduce((s, x) => s + (x.low + x.high) / 2, 0);
    if (!tot) { split[i.aiClass === "D" ? "operational" : i.aiClass === "C" ? "investigative" : "generative"] += i.expected; continue; }
    for (const x of st) split[split[x.kind] !== undefined ? x.kind : "generative"] += (i.expected * (x.low + x.high)) / 2 / tot;
  }
  const humanShare = (i: FinalItem) => {
    const st = i.subtasks ?? [];
    const tot = st.reduce((s, x) => s + (x.low + x.high) / 2, 0);
    return tot ? st.filter((x) => x.kind !== "generative").reduce((s, x) => s + (x.low + x.high) / 2, 0) / tot : i.aiClass === "C" || i.aiClass === "D" ? 1 : 0;
  };

  const scenario = (tiers: string[], label: string) => {
    const sub = list.filter((i) => tiers.includes(i.tier));
    if (!sub.length) return null;
    const a = roll(sub);
    return { label, tiers, items: sub.length, p50: a.p50, p80: a.p80, p90: a.p90, low: a.low };
  };
  const scenarios = [scenario(["mvp"], "MVP"), scenario(["mvp", "full"], "Full scope"), scenario(["mvp", "full", "optional"], "Everything incl. optional")].filter(Boolean);

  // Sanity checks on the hours themselves (estimation-method §2–4).
  const warnings: string[] = [];
  const mvpSc = scenarios.find((x: any) => x?.label === "MVP") as any;
  const fullSc = scenarios.find((x: any) => x?.label === "Full scope") as any;
  if (!slicingOut && mvpSc && fullSc && mvpSc.p50 / fullSc.p50 > 0.65) warnings.push(`The MVP is ${Math.round((mvpSc.p50 / fullSc.p50) * 100)}% of the full scope's hours. That isn't minimal; move secondary modules out of the MVP before presenting it.`);
  const vague = list.filter((i) => i.specClarity === "vague").length;
  if (vague / Math.max(1, list.length) > 0.2) warnings.push(`${vague} of ${list.length} modules have vague specs. Agents amplify ambiguity; tighten the spec (a short paid discovery) before a fixed bid.`);
  const noSubtasks = core.filter((i) => !(i.subtasks ?? []).length && i.expected >= 8).map((i) => `${i.id} ${i.title}`);
  if (noSubtasks.length) warnings.push(`Not broken into subtasks, so not really estimated yet: ${noSubtasks.slice(0, 6).join("; ")}${noSubtasks.length > 6 ? "…" : ""}.`);
  const bigGen = core.flatMap((i) => (i.subtasks ?? []).filter((x) => x.kind === "generative" && (x.low + x.high) / 2 > 3).map((x) => `${i.id}: ${x.title} (${x.low}–${x.high}h)`));
  if (bigGen.length) warnings.push(`Agent-built subtasks over ~3h should be split, or they're really hands-on work: ${bigGen.slice(0, 5).join("; ")}${bigGen.length > 5 ? "…" : ""}.`);
  const humanHeavy = core.filter((i) => humanShare(i) > 0.6 && i.expected >= 15).map((i) => `${i.id} ${i.title}`);
  if (humanHeavy.length) warnings.push(`Mostly hands-on work (agents help little): ${humanHeavy.slice(0, 6).join("; ")}${humanHeavy.length > 6 ? "…" : ""}. These carry the most risk; price them with a cap or T&M if their unknowns are outside the agency.`);

  // Release slices: the Product Owner's plan, amended by the chair, with per-slice release work.
  let slicing: any = undefined;
  if (slicingOut && finalSlices) {
    const final = finalSlices;
    const byId = new Map(list.map((i) => [i.id, i]));
    const rollIds = (ids: string[]): Rolled => { const x = roll(ids.map((id) => byId.get(id)!).filter(Boolean)); return { dev: x.dev, expected: x.expected, p50: x.p50, p80: x.p80 }; };
    const metrics = sliceMetrics(final, rollIds, {
      releaseFixedHours: settings.releaseFixedHours, releasePct: settings.releasePct, refFactor: ref.factor,
      teamSize: settings.teamSize, focusedHoursPerWeek: settings.focusedHoursPerWeek, slice1MaxShare: settings.slice1MaxShare,
    });
    const numbers = new Map(metrics.slices.map((m) => [m.id, m]));
    const challenges = redteam ? redteam.slicing_challenges : undefined;
    slicing = {
      slices: final.slices.map((x) => ({ ...x, ...numbers.get(x.id)! })),
      backlog: final.backlog,
      backlogHours: final.backlog.length ? rollIds(final.backlog.map((b) => b.itemId)).p50 : 0,
      unassigned: final.unassigned,
      unassignedHours: final.unassigned.length ? rollIds(final.unassigned).p50 : 0,
      issues: final.issues,
      chairMoves: final.chairMoves,
      firstUsers: metrics.firstUsers,
      allSlices: metrics.allSlices,
      slicingCost: metrics.slicingCost,
      capacity: metrics.capacity,
      release: metrics.release,
      warnings: metrics.warnings,
      notesMd: slicingOut.slicing_notes_md ?? "",
      clientMessageMd: slicingOut.client_message_md ?? "",
      rulingMd: synthesis?.slicing_ruling_md ?? "",
      challenges: Array.isArray(challenges) ? challenges : [],
    };
  }
  const rel = slicing?.slicingCost.hours ?? 0;
  const byType: Record<string, { ai: number; label: string; items: number }> = {};
  for (const i of core) {
    const b = (byType[i.workType] ??= { ai: 0, label: WORK_TYPE_LABEL[i.workType as keyof typeof WORK_TYPE_LABEL] ?? i.workType, items: 0 });
    b.ai += i.expected; b.items++;
  }
  const byRole: Record<string, number> = {};
  const byArea: Record<string, number> = {};
  for (const i of core) {
    byRole[i.role || "Unassigned"] = (byRole[i.role || "Unassigned"] ?? 0) + i.expected * ref.factor;
    byArea[i.area || "General"] = (byArea[i.area || "General"] ?? 0) + i.expected;
  }
  const rateFor = (role: string) => settings.roleRates[role] ?? settings.defaultRate;
  const devCost = core.reduce((s, i) => s + i.expected * rateFor(i.role), 0);
  const blendedRate = head.dev ? devCost / head.dev : settings.defaultRate;
  const engineerMonths = (head.expected + rel) / 140;
  const risks = [...(synthesis?.final_risks ?? [])];
  const plus = (x: number) => r1(x + rel);
  const report = {
    generatedAt: Date.now(),
    method: "native",
    title: intake?.project_title || synthesis?.title || run.title,
    intake, synthesis, redteam, consolidation, slicing,
    items: list,
    overheads: [],
    totals: {
      method: "native",
      modeLabel: MODE_LABEL.ai_native,
      devExpected: head.dev, devSigma: head.devSigma, overheadPct: 0, overheadHours: 0,
      referenceFactor: ref.factor, referenceSource: ref.source, referenceHours: head.refHours,
      releaseHours: rel,
      expected: plus(head.expected), p50: plus(head.p50), p80: plus(head.p80), p90: plus(head.p90), low: plus(head.low),
      scenarios, typeLabels: WORK_TYPE_LABEL,
      split: Object.fromEntries(Object.entries(split).map(([k, x]) => [k, r1(x * ref.factor)])),
      toolingCost: Math.round(engineerMonths * settings.aiToolingPerMonth),
      warnings,
      byType: Object.fromEntries(Object.entries(byType).sort((a, b) => b[1].ai - a[1].ai).map(([k, x]) => [k, { ...x, ai: r1(x.ai) }])),
      itemCount: core.length,
      extras: extras.length ? { items: extras.length, ids: extras.map((i) => i.id), p50: roll(extras).p50, p80: roll(extras).p80, source: finalSlices ? "backlog" : "optional" } : null,
      byRole: Object.fromEntries(Object.entries(byRole).map(([k, x]) => [k, r1(x)])),
      byArea: Object.fromEntries(Object.entries(byArea).map(([k, x]) => [k, r1(x)])),
      currency: settings.currency,
      blendedRate: r1(blendedRate),
      costP50: blendedRate ? Math.round(plus(head.p50) * blendedRate) : null,
      costP80: blendedRate ? Math.round(plus(head.p80) * blendedRate) : null,
      correlation: rho,
      estimators: estimates.map((e) => e.title),
    },
    risks,
    blockers: risks.filter((r: any) => r.is_blocker),
  };
  writeOut(run.id, "report", report);
  return report;
}

export function reportMarkdown(report: any): string {
  const s = report.synthesis ?? {};
  const t = report.totals;
  const lines: string[] = [];
  const sec = (title: string, body?: string) => { if (body && body.trim()) lines.push(`## ${title}\n\n${body.trim()}\n`); };
  lines.push(`# ${report.title}\n`);
  lines.push(`_Generated by Architect Council on ${new Date(report.generatedAt).toLocaleString()}_\n`);
  lines.push(`**Delivery model:** ${t.modeLabel}\n`);
  if (report.method === "native") return nativeMarkdown(report, lines);
  lines.push(`| Estimate | Hours |\n|---|---|\n| P50 | ${t.p50} |\n| P80 (recommended for fixed bids) | ${t.p80} |\n| P90 | ${t.p90} |\n`);
  lines.push(`Overheads: ${t.overheadPct}%. Calibration factor: ×${t.referenceFactor} (${t.referenceSource}).\n`);
  if (t.releaseHours > 0) lines.push(`Includes ${t.releaseHours}h of per-slice release work (see Release slices).\n`);
  for (const w of t.warnings ?? []) lines.push(`> ⚠️ ${w}\n`);
  if (t.scenarios?.length) {
    lines.push(`| Scenario | Items | P50 | P80 |\n|---|---|---|---|`);
    for (const sc of t.scenarios) lines.push(`| ${sc.label} | ${sc.items} | ${sc.p50} | ${sc.p80} |`);
    lines.push("");
  }
  if (report.slicing) lines.push(slicingMarkdown(report), "");
  if (s.slice1_definition_md) lines.push(`## Slice 1: the first launch\n\n${s.slice1_definition_md.trim()}\n`);
  else if (s.mvp_definition_md) lines.push(`## MVP definition\n\n${s.mvp_definition_md.trim()}\n`);
  if (s.client_pricing_note_md) lines.push(`## How to present this estimate\n\n${s.client_pricing_note_md.trim()}\n`);
  if (s.confidence) lines.push(`**Confidence:** ${s.confidence.level} — ${s.confidence.reason}\n`);
  sec("Executive summary", s.executive_summary_md);
  sec("Recommended approach", s.recommended_approach_md);
  sec("Architecture", s.architecture_md);
  sec("Data", s.data_md);
  sec("APIs & backend", s.api_and_backend_md);
  sec("Client apps", s.client_apps_md);
  sec("Integrations", s.integrations_md);
  sec("Security & compliance", s.security_md);
  sec("Platform & operations", s.platform_md);
  sec("Quality", s.quality_md);
  sec("AI / ML", s.ai_md);
  sec("Delivery plan", s.delivery_plan_md);
  sec("Team", s.team_md);
  lines.push(`## Work breakdown & estimate\n\n| ID | Area | Item | Role | Work type | Best | Likely | Worst | Expected |\n|---|---|---|---|---|---|---|---|---|`);
  for (const i of report.items) lines.push(`| ${i.id} | ${i.area} | ${i.title.replace(/\|/g, "/")} | ${i.role} | ${i.workType} | ${Math.round(i.best * 10) / 10} | ${Math.round(i.likely * 10) / 10} | ${Math.round(i.worst * 10) / 10} | ${Math.round(i.expected * 10) / 10} |`);
  lines.push("");
  if (report.overheads?.length) {
    lines.push(`**Overheads**\n`);
    for (const o of report.overheads) lines.push(`- ${o.name}: ${o.percent}% — ${o.rationale}`);
    lines.push("");
  }
  if (report.blockers?.length) {
    lines.push(`## Blockers\n`);
    for (const b of report.blockers) lines.push(`- **${b.title}** (owner: ${b.owner}, needed by: ${b.needed_by}) — ${b.description} _Mitigation:_ ${b.mitigation}`);
    lines.push("");
  }
  const others = (report.risks ?? []).filter((r: any) => !r.is_blocker);
  if (others.length) {
    lines.push(`## Risks\n\n| Risk | L | I | Mitigation |\n|---|---|---|---|`);
    for (const r of others) lines.push(`| ${r.title} | ${r.likelihood} | ${r.impact} | ${String(r.mitigation).replace(/\|/g, "/")} |`);
    lines.push("");
  }
  if (s.decisions?.length) {
    lines.push(`## Decision records\n`);
    for (const d of s.decisions) lines.push(`### ${d.title}\n\n- **Context:** ${d.context}\n- **Decision:** ${d.decision}\n- **Alternatives:** ${d.alternatives}\n- **Consequences:** ${d.consequences}\n- **Revisit when:** ${d.revisit_when}\n`);
  }
  if (s.readiness) {
    lines.push(`## Readiness: ${({ ready: "Ready to price", conditional: "Price with conditions", not_ready: "Not ready to price" } as any)[s.readiness.verdict] ?? s.readiness.verdict}\n\n${s.readiness.summary}\n`);
    for (const c of s.readiness.conditions ?? []) lines.push(`- [${c.type}] ${c.condition} (owner: ${c.owner})`);
    lines.push("");
  }
  if (s.not_in_scope?.length) { lines.push(`## Not in scope\n`); s.not_in_scope.forEach((q: string) => lines.push(`- ${q}`)); lines.push(""); }
  if (s.minority_report?.length) { lines.push(`## Minority report\n`); s.minority_report.forEach((m: any) => lines.push(`- **${m.view}** (${m.held_by}). Overruled because: ${m.why_overruled}`)); lines.push(""); }
  if (s.open_questions?.length) { lines.push(`## Open questions\n`); s.open_questions.forEach((q: string) => lines.push(`- ${q}`)); lines.push(""); }
  if (s.assumptions?.length) { lines.push(`## Assumptions\n`); s.assumptions.forEach((q: string) => lines.push(`- ${q}`)); lines.push(""); }
  return lines.join("\n");
}

const RELEASE_LABEL: Record<string, string> = { live_all: "Live for all users", live_pilot: "Live for a pilot group", shadow: "Shadow (visible, not trusted yet)" };
const cell = (v: unknown) => String(v ?? "").replace(/\|/g, "/").replace(/\n+/g, " ");
const wk = (w: number | null | undefined) => (w == null ? "" : ` (~${w} wk)`);

function slicingMarkdown(report: any): string {
  const sl = report.slicing;
  const titles = new Map<string, string>((report.items ?? []).map((i: any) => [i.id, i.title]));
  const lines: string[] = ["## Release slices\n"];
  const fu = sl.firstUsers;
  const all = sl.allSlices;
  if (fu) lines.push(`**First users:** ${fu.sliceId} at P50 ${fu.p50}h${wk(fu.weeksP50)}, P80 ${fu.p80}h${wk(fu.weeksP80)}.`);
  if (all) lines.push(`**All slices:** P50 ${all.p50}h${wk(all.weeksP50)}, P80 ${all.p80}h${wk(all.weeksP80)}.`);
  lines.push(`**Cost of slicing:** ${sl.slicingCost.hours}h of release work (${sl.slicingCost.pct}% on top of the build), at ${sl.release.fixedHours}h + ${sl.release.pct}% per slice.`);
  lines.push(sl.capacity ? `Weeks assume ${sl.capacity.teamSize} engineer(s) × ${sl.capacity.focusedHoursPerWeek} focused h/week and full parallelism; client gates add calendar time.\n` : "Team capacity isn't set, so no calendar weeks are shown.\n");
  lines.push(`| # | Slice | Release | Users get | P50 | P80 | Cumulative P50 | Cumulative P80 |\n|---|---|---|---|---|---|---|---|`);
  sl.slices.forEach((x: any, i: number) => lines.push(`| ${i + 1} | ${cell(x.name)}${x.reorderable ? " (can move)" : ""} | ${RELEASE_LABEL[x.releaseType] ?? x.releaseType} | ${cell(x.outcome)} | ${x.p50} | ${x.p80} | ${x.cumP50}${wk(x.cumWeeksP50)} | ${x.cumP80}${wk(x.cumWeeksP80)} |`));
  lines.push("");
  for (const x of sl.slices) {
    lines.push(`### ${x.id}. ${x.name}\n`);
    lines.push(`- **Users:** ${x.users}`);
    lines.push(`- **Learning goal:** ${x.learningGoal || "_none given_"}`);
    lines.push(`- **Success signal:** ${x.successSignal || "_none given_"}`);
    lines.push(`- **Hours:** build P50 ${x.build.p50}h + release ${x.release}h`);
    if (x.clientDecisions?.length) lines.push(`- **Client decisions:** ${x.clientDecisions.map((d: any) => `${d.decision} (by ${d.needed_by})`).join("; ")}`);
    lines.push(`- **Items:** ${x.itemIds.map((id: string) => `${id} ${titles.get(id) ?? ""}`.trim()).join("; ")}\n`);
  }
  if (sl.backlog.length) {
    lines.push(`### Backlog (${sl.backlogHours}h P50, not in any slice)\n`);
    for (const b of sl.backlog) lines.push(`- ${b.itemId} ${titles.get(b.itemId) ?? ""}: ${b.reason}`);
    lines.push("");
  }
  if (sl.unassigned.length) lines.push(`> ⚠️ Not in any slice or the backlog (${sl.unassignedHours}h P50): ${sl.unassigned.join(", ")}\n`);
  for (const w of [...sl.warnings, ...sl.issues.filter((i: any) => i.code !== "unassigned").map((i: any) => i.message)]) lines.push(`> ⚠️ ${w}\n`);
  if (sl.rulingMd?.trim()) lines.push(`**The chair's ruling on the slices:** ${sl.rulingMd.trim()}\n`);
  if (sl.clientMessageMd?.trim()) lines.push(`### Message to the client\n\n${sl.clientMessageMd.trim()}\n`);
  return lines.join("\n");
}

function nativeMarkdown(report: any, lines: string[]): string {
  const s = report.synthesis ?? {};
  const t = report.totals;
  const sec = (title: string, body?: string) => { if (body && body.trim()) lines.push(`## ${title}\n\n${body.trim()}\n`); };
  lines.push(`| Estimate | Hours |\n|---|---|\n| P50 (even odds) | ${t.p50} |\n| P80 (price fixed bids here) | ${t.p80} |\n| P90 (bad case) | ${t.p90} |\n`);
  const sp = t.split ?? {};
  lines.push(`Where the hours go: ${Math.round(sp.generative ?? 0)}h agent-built (we spec, steer and review), ${Math.round(sp.investigative ?? 0)}h hands-on (live third-party systems, debugging, tuning), ${Math.round(sp.operational ?? 0)}h people time (client, approvals, UAT). Calibration factor ×${t.referenceFactor} (${t.referenceSource}).\n`);
  for (const w of t.warnings ?? []) lines.push(`> ⚠️ ${w}\n`);
  if (t.scenarios?.length) {
    lines.push(`| Scenario | Modules | P50 | P80 |\n|---|---|---|---|`);
    for (const sc of t.scenarios) lines.push(`| ${sc.label} | ${sc.items} | ${sc.p50} | ${sc.p80} |`);
    lines.push("");
  }
  if (t.releaseHours > 0) lines.push(`Includes ${t.releaseHours}h of per-slice release work (see Release slices).\n`);
  if (t.extras) lines.push(`Not included above: ${t.extras.items} ${t.extras.source === "backlog" ? "backlog / option" : "optional"} module(s), priced separately at P50 ${t.extras.p50}h / P80 ${t.extras.p80}h (${t.extras.ids.join(", ")}).\n`);
  if (report.slicing) lines.push(slicingMarkdown(report), "");
  if (s.slice1_definition_md) lines.push(`## Slice 1: the first launch\n\n${s.slice1_definition_md.trim()}\n`);
  else if (s.mvp_definition_md) lines.push(`## MVP definition\n\n${s.mvp_definition_md.trim()}\n`);
  if (s.client_pricing_note_md) lines.push(`## How to present this estimate\n\n${s.client_pricing_note_md.trim()}\n`);
  if (s.confidence) lines.push(`**Confidence:** ${s.confidence.level} — ${s.confidence.reason}\n`);
  sec("Executive summary", s.executive_summary_md);
  sec("Recommended approach", s.recommended_approach_md);
  sec("Architecture", s.architecture_md);
  sec("Data", s.data_md);
  sec("APIs & backend", s.api_and_backend_md);
  sec("Client apps", s.client_apps_md);
  sec("Integrations", s.integrations_md);
  sec("Security & compliance", s.security_md);
  sec("Platform & operations", s.platform_md);
  sec("Quality", s.quality_md);
  sec("AI / ML", s.ai_md);
  sec("Delivery plan", s.delivery_plan_md);
  sec("Team", s.team_md);
  const n = (x: number) => Math.round(x * 10) / 10;
  lines.push(`## Modules & estimate\n\n| ID | Module | Tier | Best | Likely | Worst | Expected | Hands-on part |\n|---|---|---|---|---|---|---|---|`);
  for (const i of report.items) lines.push(`| ${i.id} | ${String(i.title).replace(/\|/g, "/")} | ${i.tier} | ${n(i.best)} | ${n(i.likely)} | ${n(i.worst)} | ${n(i.expected)} | ${String(i.humanBound ?? "").replace(/\|/g, "/")} |`);
  lines.push("");
  if (report.blockers?.length) {
    lines.push(`## Blockers\n`);
    for (const b of report.blockers) lines.push(`- **${b.title}** (owner: ${b.owner}, needed by: ${b.needed_by}) — ${b.description} _Mitigation:_ ${b.mitigation}`);
    lines.push("");
  }
  const others = (report.risks ?? []).filter((r: any) => !r.is_blocker);
  if (others.length) {
    lines.push(`## Risks\n\n| Risk | L | I | Mitigation |\n|---|---|---|---|`);
    for (const r of others) lines.push(`| ${r.title} | ${r.likelihood} | ${r.impact} | ${String(r.mitigation).replace(/\|/g, "/")} |`);
    lines.push("");
  }
  if (s.decisions?.length) {
    lines.push(`## Decision records\n`);
    for (const d of s.decisions) lines.push(`### ${d.title}\n\n- **Context:** ${d.context}\n- **Decision:** ${d.decision}\n- **Alternatives:** ${d.alternatives}\n- **Consequences:** ${d.consequences}\n- **Revisit when:** ${d.revisit_when}\n`);
  }
  if (s.readiness) {
    lines.push(`## Readiness: ${({ ready: "Ready to price", conditional: "Price with conditions", not_ready: "Not ready to price" } as any)[s.readiness.verdict] ?? s.readiness.verdict}\n\n${s.readiness.summary}\n`);
    for (const c of s.readiness.conditions ?? []) lines.push(`- [${c.type}] ${c.condition} (owner: ${c.owner})`);
    lines.push("");
  }
  if (s.not_in_scope?.length) { lines.push(`## Not in scope\n`); s.not_in_scope.forEach((q: string) => lines.push(`- ${q}`)); lines.push(""); }
  if (s.minority_report?.length) { lines.push(`## Minority report\n`); s.minority_report.forEach((m: any) => lines.push(`- **${m.view}** (${m.held_by}). Overruled because: ${m.why_overruled}`)); lines.push(""); }
  if (s.open_questions?.length) { lines.push(`## Open questions\n`); s.open_questions.forEach((q: string) => lines.push(`- ${q}`)); lines.push(""); }
  if (s.assumptions?.length) { lines.push(`## Assumptions\n`); s.assumptions.forEach((q: string) => lines.push(`- ${q}`)); lines.push(""); }
  return lines.join("\n");
}
