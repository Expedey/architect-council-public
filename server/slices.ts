// Release slices: pure validation and maths (no fs, no settings), so they can be unit-tested.
// The Product Owner proposes slices; the chair may move items; the server checks coverage and
// dependency order, and computes per-slice and cumulative hours, release overhead and calendar weeks.

/**
 * The estimated items every later step works from: the reconciled set, or (Quick mode, no reconcile)
 * the single estimator's items plus its added items. Shared by the pipeline (to tell the Product Owner
 * exactly which items to place) and the report (to total them), so the two can't drift apart.
 */
export function pickBaseItems(reconcile: any, firstEstimate: any): any[] {
  if (reconcile?.items?.length) return reconcile.items;
  if (!firstEstimate) return [];
  return [...(firstEstimate.items ?? []), ...(firstEstimate.added_items ?? [])];
}

export type ReleaseType = "live_all" | "live_pilot" | "shadow";
export interface SliceMeta {
  id: string;
  name: string;
  outcome: string;
  users: string;
  releaseType: ReleaseType;
  learningGoal: string;
  successSignal: string;
  reorderable: boolean;
  clientDecisions: { decision: string; needed_by: string }[];
  whyHere: string;
}
export interface FinalSlice extends SliceMeta { itemIds: string[] }
export type IssueCode =
  | "unknown_id" | "duplicate" | "duplicate_slice_id" | "unknown_slice" | "conflicting_assignment"
  | "unassigned" | "empty_slice" | "dependency" | "no_learning_goal" | "no_live_slice";
export interface SliceIssue { code: IssueCode; message: string; sliceId?: string; itemId?: string }
export interface FinalSlicing {
  slices: FinalSlice[];
  backlog: { itemId: string; reason: string }[];
  unassigned: string[];
  issues: SliceIssue[];
  /** Items the chair moved or placed: itemId → target. */
  chairMoves: { itemId: string; to: string; reason: string }[];
}

const BACKLOG = "backlog";
const isBacklog = (s: string) => s.trim().toLowerCase() === BACKLOG;
const RELEASE_TYPES: ReleaseType[] = ["live_all", "live_pilot", "shadow"];

/**
 * Applies the chair's assignments to the Product Owner's slices and checks the result.
 * Never throws: every problem becomes an issue, and every final item ends up in exactly one of
 * a slice, the backlog, or `unassigned`.
 */
export function finalizeSlices(
  slicing: any,
  assignments: { item_id: string; slice_id: string; reason?: string }[] | undefined,
  itemIds: string[],
  deps: Map<string, string[]>,
): FinalSlicing {
  const issues: SliceIssue[] = [];
  const known = new Set(itemIds);
  const placed = new Map<string, string>(); // itemId → sliceId | "backlog"
  const reasons = new Map<string, string>(); // backlog reasons
  const metas: SliceMeta[] = [];
  // Slice ids, keyed case-insensitively so "s2" and "S2" are the same slice for the chair's moves.
  const sliceIds = new Map<string, string>(); // lower-case id → id as used
  // A renamed slice must not take an id the Product Owner gave a later slice, or the chair's moves would land in the wrong one.
  const givenIds = new Set<string>((Array.isArray(slicing?.slices) ? slicing.slices : []).map((x: any) => String(x?.id ?? "").trim().toLowerCase()).filter(Boolean));
  const freeId = () => { let n = metas.length + 1; while (sliceIds.has(`s${n}`) || givenIds.has(`s${n}`)) n++; return `S${n}`; };

  for (const s of slicing?.slices ?? []) {
    const given = String(s?.id ?? "").trim();
    let id = given;
    if (!id || sliceIds.has(id.toLowerCase()) || isBacklog(id)) {
      id = freeId(); // a missing or repeated id must never merge two slices into one
      if (given) issues.push({ code: "duplicate_slice_id", sliceId: id, message: `Slice id "${given}" was repeated or reserved; that slice is shown as ${id}.` });
    }
    sliceIds.set(id.toLowerCase(), id);
    metas.push({
      id,
      name: String(s?.name ?? id),
      outcome: String(s?.outcome ?? ""),
      users: String(s?.users ?? ""),
      releaseType: RELEASE_TYPES.includes(s?.release_type) ? s.release_type : "live_all",
      learningGoal: String(s?.learning_goal ?? "").trim(),
      successSignal: String(s?.success_signal ?? "").trim(),
      reorderable: !!s?.reorderable,
      clientDecisions: Array.isArray(s?.client_decisions) ? s.client_decisions : [],
      whyHere: String(s?.why_here ?? ""),
    });
    for (const raw of s?.item_ids ?? []) {
      const itemId = String(raw);
      if (!known.has(itemId)) { issues.push({ code: "unknown_id", itemId, sliceId: id, message: `${id} lists ${itemId}, which isn't an estimated item. Ignored.` }); continue; }
      if (placed.has(itemId)) { issues.push({ code: "duplicate", itemId, sliceId: id, message: `${itemId} is in ${placed.get(itemId)} and ${id}. Kept in ${placed.get(itemId)}.` }); continue; }
      placed.set(itemId, id);
    }
  }
  for (const b of slicing?.backlog ?? []) {
    const itemId = String(b?.item_id ?? "");
    if (!known.has(itemId)) { issues.push({ code: "unknown_id", itemId, message: `The backlog lists ${itemId}, which isn't an estimated item. Ignored.` }); continue; }
    if (placed.has(itemId)) { issues.push({ code: "duplicate", itemId, message: `${itemId} is in ${placed.get(itemId)} and the backlog. Kept in ${placed.get(itemId)}.` }); continue; }
    placed.set(itemId, BACKLOG);
    reasons.set(itemId, String(b?.reason ?? ""));
  }

  // The chair's moves, in order: the last one for an item wins.
  const chairMoves: FinalSlicing["chairMoves"] = [];
  const chairTarget = new Map<string, string>();
  for (const a of assignments ?? []) {
    const itemId = String(a?.item_id ?? "");
    const raw = String(a?.slice_id ?? "").trim();
    const to = isBacklog(raw) ? BACKLOG : sliceIds.get(raw.toLowerCase()) ?? raw;
    if (!known.has(itemId)) { issues.push({ code: "unknown_id", itemId, message: `The chair assigned ${itemId}, which isn't an estimated item. Ignored.` }); continue; }
    if (to !== BACKLOG && !sliceIds.has(to.toLowerCase())) { issues.push({ code: "unknown_slice", itemId, message: `The chair assigned ${itemId} to "${raw}", which isn't a slice. Ignored.` }); continue; }
    const prev = chairTarget.get(itemId);
    if (prev !== undefined && prev !== to) issues.push({ code: "conflicting_assignment", itemId, message: `The chair assigned ${itemId} to both ${prev} and ${to}. Used ${to}.` });
    chairTarget.set(itemId, to);
    placed.set(itemId, to);
    if (to === BACKLOG) reasons.set(itemId, String(a?.reason ?? "")); else reasons.delete(itemId);
    chairMoves.push({ itemId, to, reason: String(a?.reason ?? "") });
  }

  const unassigned = itemIds.filter((id) => !placed.has(id));
  if (unassigned.length) issues.push({ code: "unassigned", message: `${unassigned.length} estimated item(s) aren't in any slice or the backlog: ${unassigned.join(", ")}. They're shown separately and not counted in slice totals.` });

  // Build slices in the Product Owner's order, keeping the item order of the final item list.
  let slices: FinalSlice[] = metas.map((m) => ({ ...m, itemIds: itemIds.filter((id) => placed.get(id) === m.id) }));
  for (const s of slices) if (!s.itemIds.length) issues.push({ code: "empty_slice", sliceId: s.id, message: `${s.id} (${s.name}) has no items and was dropped.` });
  slices = slices.filter((s) => s.itemIds.length);

  // Dependency order: an item may not ship before an item it depends on.
  const pos = new Map<string, number>();
  slices.forEach((s, i) => s.itemIds.forEach((id) => pos.set(id, i)));
  for (const s of slices) {
    for (const id of s.itemIds) {
      for (const dep of deps.get(id) ?? []) {
        if (!known.has(dep)) continue;
        const dp = pos.get(dep);
        if (dp === undefined || dp > pos.get(id)!) {
          const where = dp === undefined ? (placed.get(dep) === BACKLOG ? "the backlog" : "no slice") : slices[dp].id;
          issues.push({ code: "dependency", sliceId: s.id, itemId: id, message: `${id} in ${s.id} depends on ${dep}, which is in ${where}.` });
        }
      }
    }
    if (!s.learningGoal) issues.push({ code: "no_learning_goal", sliceId: s.id, message: `${s.id} (${s.name}) has no learning goal.` });
  }
  if (slices.length && !slices.some((s) => s.releaseType !== "shadow")) issues.push({ code: "no_live_slice", message: "Every slice is a shadow release, so no slice puts the product in front of users." });

  const backlog = itemIds.filter((id) => placed.get(id) === BACKLOG).map((itemId) => ({ itemId, reason: reasons.get(itemId) ?? "" }));
  return { slices, backlog, unassigned, issues, chairMoves };
}

/** Roll-up of a set of items, as computed by the report (correlation, AI conversion, overheads, reference factor). */
export interface Rolled { dev: number; expected: number; p50: number; p80: number }
export interface SliceOptions {
  releaseFixedHours: number;
  releasePct: number;
  /** The reference-class factor the totals use; the release line scales with it like every other hour. */
  refFactor: number;
  teamSize: number;
  focusedHoursPerWeek: number;
  slice1MaxShare: number;
}
export interface SliceNumbers {
  id: string;
  build: { p50: number; p80: number };
  release: number;
  p50: number;
  p80: number;
  cumP50: number;
  cumP80: number;
  cumWeeksP50: number | null;
  cumWeeksP80: number | null;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Calendar weeks for a number of hours at the given capacity, rounded up to half-weeks. Null when capacity isn't set. */
export function toWeeks(hours: number, teamSize: number, focusedHoursPerWeek: number): number | null {
  const capacity = teamSize * focusedHoursPerWeek;
  if (!(capacity > 0)) return null;
  return Math.ceil((hours / capacity) * 2) / 2;
}

export function sliceMetrics(final: FinalSlicing, roll: (ids: string[]) => Rolled, o: SliceOptions) {
  const weeks = (h: number) => toWeeks(h, o.teamSize, o.focusedHoursPerWeek);
  const perSlice: SliceNumbers[] = [];
  const union: string[] = [];
  let releaseSoFar = 0;
  for (const s of final.slices) {
    const own = roll(s.itemIds);
    const release = r1((o.releaseFixedHours + (o.releasePct / 100) * own.dev) * o.refFactor);
    union.push(...s.itemIds);
    releaseSoFar += release;
    const cum = roll(union);
    // P80s don't add up, so the running total rolls up all items so far; release lines are fixed amounts and do add.
    const cumP50 = r1(cum.p50 + releaseSoFar);
    const cumP80 = r1(cum.p80 + releaseSoFar);
    perSlice.push({
      id: s.id, build: { p50: own.p50, p80: own.p80 }, release,
      p50: r1(own.p50 + release), p80: r1(own.p80 + release),
      cumP50, cumP80, cumWeeksP50: weeks(cumP50), cumWeeksP80: weeks(cumP80),
    });
  }
  const last = perSlice[perSlice.length - 1];
  const firstLiveIdx = final.slices.findIndex((s) => s.releaseType !== "shadow");
  const firstLive = firstLiveIdx >= 0 ? perSlice[firstLiveIdx] : null;
  const releaseTotal = r1(releaseSoFar);
  const allP50 = last?.cumP50 ?? 0;
  const withoutRelease = allP50 - releaseTotal;
  const capacitySet = o.teamSize * o.focusedHoursPerWeek > 0;

  const warnings: string[] = [];
  if (perSlice.length === 1) warnings.push("There is only one slice, so this is a single launch: slicing adds release work without getting users in earlier.");
  if (perSlice.length > 12) warnings.push(`${perSlice.length} slices is a lot. Each one carries its own release work; consider merging neighbours.`);
  if (perSlice.length > 1 && allP50 > 0 && perSlice[0].p50 / allP50 > o.slice1MaxShare) warnings.push(`Slice 1 is ${Math.round((perSlice[0].p50 / allP50) * 100)}% of all slice hours (warning above ${Math.round(o.slice1MaxShare * 100)}%). A first launch that large delays real users; move secondary work to later slices.`);
  for (const s of perSlice) {
    const build = roll(final.slices.find((x) => x.id === s.id)!.itemIds).expected;
    if (build > 0 && s.release / build > 0.3) warnings.push(`${s.id}'s release work (${s.release}h) is over 30% of its build hours (${r1(build)}h). It's probably too thin to be worth its own release; merge it with a neighbour.`);
  }

  return {
    slices: perSlice,
    firstUsers: firstLive ? { sliceId: firstLive.id, p50: firstLive.cumP50, p80: firstLive.cumP80, weeksP50: firstLive.cumWeeksP50, weeksP80: firstLive.cumWeeksP80 } : null,
    allSlices: last ? { p50: last.cumP50, p80: last.cumP80, weeksP50: last.cumWeeksP50, weeksP80: last.cumWeeksP80 } : null,
    slicingCost: { hours: releaseTotal, pct: withoutRelease > 0 ? r1((releaseTotal / withoutRelease) * 100) : 0 },
    capacity: capacitySet ? { teamSize: o.teamSize, focusedHoursPerWeek: o.focusedHoursPerWeek, hoursPerWeek: o.teamSize * o.focusedHoursPerWeek } : null,
    release: { fixedHours: o.releaseFixedHours, pct: o.releasePct },
    warnings,
  };
}
