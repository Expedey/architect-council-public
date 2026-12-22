import { test, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { writeRun, SLICING, SYNTHESIS } from "./test-fixtures.js";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "council-report-"));
process.env.COUNCIL_DATA_DIR = dataDir;
let store: typeof import("./store.js");
let report: typeof import("./report.js");
let council: typeof import("./council.js");
before(async () => {
  store = await import("./store.js");
  report = await import("./report.js");
  council = await import("./council.js");
});
const build = (id: string) => report.buildReport(store.loadRun(id)!) as any;

test("a run with slices gets a full slicing block that covers every item", () => {
  writeRun(dataDir, "withslices", { mode: "full", slicing: SLICING, redteam: { slicing_challenges: [] } });
  const r = build("withslices");
  const sl = r.slicing;
  assert.ok(sl, "slicing block present");
  assert.deepEqual(sl.slices.map((s: any) => s.id), ["S1", "S2", "S3"]);
  const placed = [...sl.slices.flatMap((s: any) => s.itemIds), ...sl.backlog.map((b: any) => b.itemId), ...sl.unassigned];
  assert.deepEqual(placed.sort(), r.items.map((i: any) => i.id).sort());
  assert.equal(sl.issues.length, 0, JSON.stringify(sl.issues));
  assert.equal(sl.firstUsers.sliceId, "S1");
  // All slices = every non-backlog item rolled up together, plus the release lines.
  const releases = sl.slices.reduce((s: number, x: any) => s + x.release, 0);
  assert.ok(sl.allSlices.p50 > releases);
  assert.ok(sl.allSlices.p80 <= sl.slices.reduce((s: number, x: any) => s + x.p80, 0) + 1e-9);
  assert.equal(sl.slicingCost.hours, Math.round(releases * 10) / 10);
  assert.equal(r.items.find((i: any) => i.id === "BE-03").dependsOn[0], "BE-02");
  assert.ok(!r.totals.warnings.some((w: string) => w.startsWith("The MVP is")), "MVP warning replaced by slice checks");
});

test("headline totals include the release work when slices exist, and only then", () => {
  writeRun(dataDir, "headline-sliced", { mode: "full", slicing: SLICING });
  writeRun(dataDir, "headline-plain", { mode: "full" });
  const sliced = build("headline-sliced");
  const plain = build("headline-plain");
  const rel = sliced.slicing.slicingCost.hours;
  assert.ok(rel > 0);
  assert.equal(sliced.totals.releaseHours, rel);
  assert.equal(plain.totals.releaseHours, 0);
  for (const k of ["p50", "p80", "p90"] as const) {
    assert.equal(sliced.totals[k], Math.round((plain.totals[k] + rel) * 10) / 10, k);
    assert.equal(sliced.totals.traditional[k], Math.round((plain.totals.traditional[k] + sliced.totals.traditional.releaseHours) * 10) / 10, `traditional ${k}`);
  }
  // In AI mode the traditional reference has more build hours, so its release lines are larger.
  assert.ok(sliced.totals.traditional.releaseHours > rel, "traditional release lines are sized on traditional hours");
  // Headline = every estimated item (slices + backlog) + release work, so it's at least the slices' total.
  assert.ok(sliced.totals.p50 >= sliced.slicing.allSlices.p50);
});

test("a run from before slicing has no slicing block and keeps the MVP view", () => {
  writeRun(dataDir, "oldrun", { mode: "full" });
  const r = build("oldrun");
  assert.equal(r.slicing, undefined);
  assert.ok(r.totals.scenarios.length > 0);
  assert.ok(!report.reportMarkdown(r).includes("## Release slices"));
});

test("Quick mode slices the single estimate, including its added items", () => {
  const slicing = { ...SLICING, slices: SLICING.slices.map((s, i) => (i === 0 ? { ...s, item_ids: [...s.item_ids, "NEW-EB-01"] } : s)) };
  writeRun(dataDir, "quick", { mode: "quick", slicing });
  const r = build("quick");
  assert.ok(r.slicing.slices[0].itemIds.includes("NEW-EB-01"));
  assert.equal(r.slicing.unassigned.length, 0);
});

test("chair moves apply, and a new chair item without a slice shows as unassigned", () => {
  const synthesis = {
    ...SYNTHESIS,
    new_items: [{ id: "CH-01", area: "Quality", title: "Load test", role: "QA", work_type: "test_automation", ai_class: "B", tier: "full", best: 4, likely: 8, worst: 16, rationale: "red team" }],
    slice_assignments: [{ item_id: "BE-05", slice_id: "backlog", reason: "wait for pilot" }],
  };
  writeRun(dataDir, "chair", { mode: "full", slicing: SLICING, synthesis });
  const r = build("chair");
  assert.ok(r.slicing.backlog.some((b: any) => b.itemId === "BE-05"));
  assert.ok(!r.slicing.slices.some((s: any) => s.id === "S3"), "S3 lost its only item and was dropped");
  assert.deepEqual(r.slicing.unassigned, ["CH-01"]);
  assert.ok(r.slicing.unassignedHours > 0);
});

test("a red team from before slicing is noted", () => {
  writeRun(dataDir, "oldredteam", { mode: "full", slicing: SLICING, redteam: { verdict: "ok" } });
  assert.ok(build("oldredteam").slicing.warnings.some((w: string) => w.includes("didn't check the slice plan")));
});

test("an older review resumed into slicing warns about possible double counting and an unruled chair", () => {
  const { slice_assignments, ...oldChair } = SYNTHESIS; // a chair from before slicing has no slice_assignments
  const dir = writeRun(dataDir, "legacy", { mode: "full", slicing: SLICING, synthesis: oldChair });
  const runFile = path.join(dir, "run.json");
  const r = JSON.parse(fs.readFileSync(runFile, "utf8"));
  r.phases = ["intake", "questions", "specialists", "consolidation", "estimation", "reconcile", "redteam", "synthesis"].map((k) => ({ key: k, label: k, status: k === "synthesis" ? "active" : "done" }));
  fs.writeFileSync(runFile, JSON.stringify(r));
  const warnings: string[] = build("legacy").slicing.warnings;
  assert.ok(warnings.some((w) => w.includes("started before release slicing existed")));
  assert.ok(warnings.some((w) => w.includes("chair ruled before slicing existed")));
  writeRun(dataDir, "current", { mode: "full", slicing: SLICING });
  assert.ok(!build("current").slicing.warnings.some((w: string) => w.includes("before")), "no legacy warnings on a current run");
});

test("changing the release and capacity settings changes the numbers without a re-run", () => {
  writeRun(dataDir, "settings", { mode: "full", slicing: SLICING });
  council.saveSettings({ releaseFixedHours: 6, releasePct: 8, teamSize: 3, focusedHoursPerWeek: 30 });
  const a = build("settings").slicing;
  council.saveSettings({ releaseFixedHours: 12, releasePct: 15, teamSize: 0 });
  const b = build("settings").slicing;
  assert.ok(b.slicingCost.hours > a.slicingCost.hours);
  assert.ok(a.allSlices.weeksP50 > 0);
  assert.equal(b.allSlices.weeksP50, null);
  council.saveSettings({ releaseFixedHours: 6, releasePct: 8, teamSize: 3, focusedHoursPerWeek: 30 });
});

test("the Markdown export carries the slices, backlog and client message", () => {
  writeRun(dataDir, "md", { mode: "full", slicing: SLICING, synthesis: { ...SYNTHESIS, slice1_definition_md: "Pilot clinics can book." } });
  const md = report.reportMarkdown(build("md"));
  assert.match(md, /## Release slices/);
  assert.match(md, /### S1\. Book a slot/);
  assert.match(md, /### Backlog/);
  assert.match(md, /### Message to the client/);
  assert.match(md, /## Slice 1: the first launch/);
  assert.match(md, /Includes \d+(\.\d)?h of per-slice release work/);
  assert.doesNotMatch(md, /## MVP definition/);
});
