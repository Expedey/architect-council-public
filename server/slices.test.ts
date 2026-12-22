import { test } from "node:test";
import assert from "node:assert/strict";
import { finalizeSlices, sliceMetrics, toWeeks, pickBaseItems, type Rolled } from "./slices.js";

const ITEMS = ["A", "B", "C", "D", "E"];
const NO_DEPS = new Map<string, string[]>();
const slice = (id: string, item_ids: string[], extra: Record<string, unknown> = {}) =>
  ({ id, name: id, outcome: "", users: "", release_type: "live_all", learning_goal: "learn", success_signal: "signal", item_ids, reorderable: false, client_decisions: [], why_here: "", ...extra });
const codes = (issues: { code: string }[]) => issues.map((i) => i.code).sort();

// --------------------------------------------------------------- coverage

test("every item lands in exactly one place: slices, backlog or unassigned", () => {
  const f = finalizeSlices({ slices: [slice("S1", ["A", "B"]), slice("S2", ["C"])], backlog: [{ item_id: "D", reason: "later" }] }, [], ITEMS, NO_DEPS);
  const placed = [...f.slices.flatMap((s) => s.itemIds), ...f.backlog.map((b) => b.itemId), ...f.unassigned];
  assert.deepEqual(placed.sort(), ITEMS);
  assert.deepEqual(f.unassigned, ["E"]);
  assert.deepEqual(codes(f.issues), ["unassigned"]);
});

test("an item listed twice stays in the earliest slice", () => {
  const f = finalizeSlices({ slices: [slice("S1", ["A", "B"]), slice("S2", ["B", "C"])], backlog: [{ item_id: "A", reason: "x" }] }, [], ["A", "B", "C"], NO_DEPS);
  assert.deepEqual(f.slices.map((s) => s.itemIds), [["A", "B"], ["C"]]);
  assert.deepEqual(f.backlog, []);
  assert.deepEqual(codes(f.issues), ["duplicate", "duplicate"]);
});

test("unknown item ids are dropped and flagged", () => {
  const f = finalizeSlices({ slices: [slice("S1", ["A", "ZZ"])], backlog: [{ item_id: "YY", reason: "" }] }, [{ item_id: "XX", slice_id: "S1" }], ["A"], NO_DEPS);
  assert.deepEqual(f.slices[0].itemIds, ["A"]);
  assert.deepEqual(codes(f.issues), ["unknown_id", "unknown_id", "unknown_id"]);
});

test("empty slices are dropped and flagged", () => {
  const f = finalizeSlices({ slices: [slice("S1", ["A"]), slice("S2", [])] }, [], ["A"], NO_DEPS);
  assert.deepEqual(f.slices.map((s) => s.id), ["S1"]);
  assert.deepEqual(codes(f.issues), ["empty_slice"]);
});

// --------------------------------------------------------------- chair moves

test("the chair can move items, place new ones and send items to the backlog", () => {
  const f = finalizeSlices(
    { slices: [slice("S1", ["A", "B"]), slice("S2", ["C"])], backlog: [] },
    [{ item_id: "B", slice_id: "S2", reason: "too big for S1" }, { item_id: "NEW-1", slice_id: "S1", reason: "red team" }, { item_id: "C", slice_id: "Backlog", reason: "wait" }],
    ["A", "B", "C", "NEW-1"], NO_DEPS,
  );
  assert.deepEqual(f.slices.map((s) => [s.id, s.itemIds]), [["S1", ["A", "NEW-1"]], ["S2", ["B"]]]);
  assert.deepEqual(f.backlog, [{ itemId: "C", reason: "wait" }]);
  assert.equal(f.issues.length, 0);
  assert.equal(f.chairMoves.length, 3);
});

test("a new chair item without a slice is unassigned, never dropped", () => {
  const f = finalizeSlices({ slices: [slice("S1", ["A"])] }, [], ["A", "NEW-1"], NO_DEPS);
  assert.deepEqual(f.unassigned, ["NEW-1"]);
});

test("conflicting chair moves: the last one wins and it's flagged", () => {
  const f = finalizeSlices({ slices: [slice("S1", ["A"]), slice("S2", ["B"])] }, [{ item_id: "A", slice_id: "S2" }, { item_id: "A", slice_id: "backlog" }], ["A", "B"], NO_DEPS);
  assert.deepEqual(f.backlog.map((b) => b.itemId), ["A"]);
  assert.ok(codes(f.issues).includes("conflicting_assignment"));
});

test("a chair move to a slice that doesn't exist is ignored and flagged", () => {
  const f = finalizeSlices({ slices: [slice("S1", ["A"])] }, [{ item_id: "A", slice_id: "S9" }], ["A"], NO_DEPS);
  assert.deepEqual(f.slices[0].itemIds, ["A"]);
  assert.deepEqual(codes(f.issues), ["unknown_slice"]);
});

// --------------------------------------------------------------- dependencies and quality checks

test("an item shipping before something it depends on is flagged", () => {
  const deps = new Map([["A", ["C"]], ["B", ["A"]]]);
  const f = finalizeSlices({ slices: [slice("S1", ["A", "B"]), slice("S2", ["C"])] }, [], ["A", "B", "C"], deps);
  const dep = f.issues.filter((i) => i.code === "dependency");
  assert.equal(dep.length, 1);
  assert.equal(dep[0].itemId, "A");
});

test("dependencies in the same or an earlier slice are fine; unknown dependency ids are ignored", () => {
  const deps = new Map([["B", ["A"]], ["C", ["A", "B", "NOT-AN-ITEM"]]]);
  const f = finalizeSlices({ slices: [slice("S1", ["A", "B"]), slice("S2", ["C"])] }, [], ["A", "B", "C"], deps);
  assert.equal(f.issues.length, 0);
});

test("a dependency left in the backlog is flagged", () => {
  const f = finalizeSlices({ slices: [slice("S1", ["A"])], backlog: [{ item_id: "B", reason: "" }] }, [], ["A", "B"], new Map([["A", ["B"]]]));
  assert.match(f.issues.find((i) => i.code === "dependency")!.message, /backlog/);
});

test("slices without a learning goal, and plans with no live slice, are flagged", () => {
  const f = finalizeSlices({ slices: [slice("S1", ["A"], { learning_goal: " ", release_type: "shadow" })] }, [], ["A"], NO_DEPS);
  assert.deepEqual(codes(f.issues), ["no_learning_goal", "no_live_slice"]);
});

test("repeated or missing slice ids never merge two slices", () => {
  for (const ids of [["S2", "S2"], ["S2", ""], ["", "S1"], ["S1", "s1"], ["backlog", "S1"]]) {
    const f = finalizeSlices({ slices: [slice(ids[0], ["A"]), slice(ids[1], ["B"])] }, [], ["A", "B"], NO_DEPS);
    assert.equal(f.slices.length, 2, ids.join(","));
    assert.equal(new Set(f.slices.map((s) => s.id.toLowerCase())).size, 2, `unique ids for ${ids.join(",")}`);
    assert.deepEqual(f.slices.map((s) => s.itemIds), [["A"], ["B"]], `items stay apart for ${ids.join(",")}`);
  }
});

test("a renamed duplicate never takes a later slice's id, so chair moves land where intended", () => {
  const f = finalizeSlices({ slices: [slice("S1", ["A"]), slice("S1", ["B"]), slice("S2", ["C"])] }, [{ item_id: "A", slice_id: "S2" }], ["A", "B", "C"], NO_DEPS);
  assert.deepEqual(f.slices.map((s) => [s.id, s.itemIds]), [["S3", ["B"]], ["S2", ["A", "C"]]]);
});

test("chair slice ids match case-insensitively", () => {
  const f = finalizeSlices({ slices: [slice("S1", ["A"]), slice("S2", ["B"])] }, [{ item_id: "A", slice_id: " s2 " }], ["A", "B"], NO_DEPS);
  assert.deepEqual(f.slices.map((s) => [s.id, s.itemIds]), [["S2", ["A", "B"]]]);
  assert.deepEqual(codes(f.issues), ["empty_slice"]);
});

test("bad input never throws", () => {
  assert.doesNotThrow(() => finalizeSlices(null, undefined, ["A"], NO_DEPS));
  assert.doesNotThrow(() => finalizeSlices({ slices: [{}], backlog: [{}] }, [{} as any], ["A"], NO_DEPS));
  const f = finalizeSlices({ slices: [slice("S1", ["A"]), slice("S1", ["B"])] }, [], ["A", "B"], NO_DEPS);
  assert.equal(new Set(f.slices.map((s) => s.id)).size, 2, "duplicate slice ids are renamed");
});

// --------------------------------------------------------------- maths

/** A stub roll-up: every item is 10h dev, expected = dev, P50 = expected, P80 = expected + 2·√n (sub-additive like the real one). */
const stubRoll = (ids: string[]): Rolled => ({ dev: 10 * ids.length, expected: 10 * ids.length, p50: 10 * ids.length, p80: 10 * ids.length + 2 * Math.sqrt(ids.length) });
const OPTS = { releaseFixedHours: 6, releasePct: 8, refFactor: 1, teamSize: 2, focusedHoursPerWeek: 30, slice1MaxShare: 0.4 };
const twoSlices = () => finalizeSlices({ slices: [slice("S1", ["A", "B"]), slice("S2", ["C", "D", "E"])] }, [], ITEMS, NO_DEPS);

test("release line = (fixed + pct × slice dev hours) × reference factor", () => {
  const m = sliceMetrics(twoSlices(), stubRoll, OPTS);
  assert.equal(m.slices[0].release, 6 + 0.08 * 20);
  assert.equal(m.slices[1].release, 6 + 0.08 * 30);
  const m2 = sliceMetrics(twoSlices(), stubRoll, { ...OPTS, refFactor: 1.5 });
  assert.equal(m2.slices[0].release, Math.round((6 + 0.08 * 20) * 1.5 * 10) / 10);
});

test("cumulative P80 rolls up items together, so it never exceeds the sum of slice P80s", () => {
  const m = sliceMetrics(twoSlices(), stubRoll, OPTS);
  const sumP80 = m.slices.reduce((s, x) => s + x.p80, 0);
  const releases = m.slices[0].release + m.slices[1].release;
  // Exactly the roll-up of all five items plus both release lines…
  assert.equal(m.slices[1].cumP80, Math.round((stubRoll(ITEMS).p80 + releases) * 10) / 10);
  // …which is strictly less than adding the slice P80s, because spreads partly cancel out.
  assert.ok(m.slices[1].cumP80 < sumP80, `${m.slices[1].cumP80} < ${sumP80}`);
  assert.equal(m.slices[1].cumP50, Math.round((50 + m.slices[0].release + m.slices[1].release) * 10) / 10);
});

test("cost of slicing = the sum of the release lines", () => {
  const m = sliceMetrics(twoSlices(), stubRoll, OPTS);
  const releases = m.slices.reduce((s, x) => s + x.release, 0);
  assert.equal(m.slicingCost.hours, Math.round(releases * 10) / 10);
  assert.equal(m.slicingCost.pct, Math.round((releases / 50) * 1000) / 10);
});

test("weeks = hours ÷ capacity, rounded up to half-weeks; no capacity gives no weeks", () => {
  assert.equal(toWeeks(60, 2, 30), 1);
  assert.equal(toWeeks(61, 2, 30), 1.5);
  assert.equal(toWeeks(91, 2, 30), 2);
  assert.equal(toWeeks(100, 0, 30), null);
  assert.equal(toWeeks(100, 3, 0), null);
  const m = sliceMetrics(twoSlices(), stubRoll, { ...OPTS, teamSize: 0 });
  assert.equal(m.slices[0].cumWeeksP50, null);
  assert.equal(m.capacity, null);
});

test("first users come from the first live slice, not a shadow one", () => {
  const f = finalizeSlices({ slices: [slice("S1", ["A"], { release_type: "shadow" }), slice("S2", ["B"], { release_type: "live_pilot" }), slice("S3", ["C"])] }, [], ["A", "B", "C"], NO_DEPS);
  const m = sliceMetrics(f, stubRoll, OPTS);
  assert.equal(m.firstUsers!.sliceId, "S2");
  assert.equal(m.firstUsers!.p50, m.slices[1].cumP50);
  const none = sliceMetrics(finalizeSlices({ slices: [slice("S1", ["A"], { release_type: "shadow" })] }, [], ["A"], NO_DEPS), stubRoll, OPTS);
  assert.equal(none.firstUsers, null);
});

test("warnings: oversized slice 1, thin slices, a single slice", () => {
  const big = finalizeSlices({ slices: [slice("S1", ["A", "B", "C", "D"]), slice("S2", ["E"])] }, [], ITEMS, NO_DEPS);
  const m = sliceMetrics(big, stubRoll, OPTS);
  assert.ok(m.warnings.some((w) => w.startsWith("Slice 1 is")));
  assert.ok(m.warnings.some((w) => w.startsWith("S2's release work")), "a 10h slice with 6.8h of release work is too thin");
  const one = sliceMetrics(finalizeSlices({ slices: [slice("S1", ITEMS)] }, [], ITEMS, NO_DEPS), stubRoll, OPTS);
  assert.ok(one.warnings.some((w) => w.includes("single launch")));
});

test("no slices gives empty metrics, not a crash", () => {
  const m = sliceMetrics(finalizeSlices({ slices: [] }, [], ["A"], NO_DEPS), stubRoll, OPTS);
  assert.equal(m.allSlices, null);
  assert.equal(m.firstUsers, null);
  assert.deepEqual(m.slicingCost, { hours: 0, pct: 0 });
});

// --------------------------------------------------------------- base items

test("base items: reconciled set first, else the single estimate plus its added items", () => {
  assert.deepEqual(pickBaseItems({ items: [{ id: "R" }] }, { items: [{ id: "E" }] }).map((i) => i.id), ["R"]);
  assert.deepEqual(pickBaseItems({ items: [] }, { items: [{ id: "E" }], added_items: [{ id: "N" }] }).map((i) => i.id), ["E", "N"]);
  assert.deepEqual(pickBaseItems(null, null), []);
});
