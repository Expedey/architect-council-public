import { test, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// paths.ts reads COUNCIL_DATA_DIR at import time, so set it before loading any server module.
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "council-store-"));
process.env.COUNCIL_DATA_DIR = dataDir;
let store: typeof import("./store.js");
before(async () => { store = await import("./store.js"); });

const OLD_KEYS = ["intake", "questions", "specialists", "consolidation", "estimation", "reconcile", "redteam", "synthesis"] as const;
const oldRun = (status: (k: string) => string) => ({
  id: "oldrun01", title: "Old", createdAt: 1, updatedAt: 1, mode: "full", status: "done", phase: "synthesis",
  phases: OLD_KEYS.map((k) => ({ key: k, label: k, status: status(k) })),
  agents: {}, inputs: [], notes: "", usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
}) as any;

test("a completed run from before slicing gets the phase, marked skipped", () => {
  const run = oldRun(() => "done");
  assert.equal(store.normalizePhases(run), true);
  assert.deepEqual(run.phases.map((p: any) => p.key), store.PHASES.map((p) => p.key));
  assert.equal(run.phases.find((p: any) => p.key === "slicing").status, "skipped");
  assert.equal(run.phases.find((p: any) => p.key === "redteam").status, "done");
  assert.deepEqual(run.addedPhases, ["slicing"]);
});

test("only runs whose estimates were already done are marked as estimated before slicing", () => {
  const estimated = oldRun((k) => (["intake", "questions", "specialists", "consolidation", "estimation"].includes(k) ? "done" : "pending"));
  store.normalizePhases(estimated);
  assert.equal(estimated.estimatedBeforeSlicing, true);
  const waiting = oldRun((k) => (k === "intake" ? "done" : k === "questions" ? "active" : "pending"));
  store.normalizePhases(waiting);
  assert.deepEqual(waiting.addedPhases, ["slicing"]);
  assert.equal(waiting.estimatedBeforeSlicing, undefined, "a run still waiting for answers estimates under the new rules");
});

test("a run interrupted before the red team gets the phase as pending", () => {
  const run = oldRun((k) => (["intake", "questions", "specialists", "consolidation", "estimation", "reconcile"].includes(k) ? "done" : k === "redteam" ? "active" : "pending"));
  store.normalizePhases(run);
  assert.equal(run.phases.find((p: any) => p.key === "slicing").status, "pending");
});

test("a current run is left untouched", () => {
  const run = oldRun(() => "pending");
  run.phases = store.PHASES.map((p) => ({ key: p.key, label: p.label, status: "pending" }));
  const before = JSON.stringify(run.phases);
  assert.equal(store.normalizePhases(run), false);
  assert.equal(JSON.stringify(run.phases), before);
  assert.equal(run.addedPhases, undefined);
});

test("loadRun normalises old runs read from disk", () => {
  const run = oldRun(() => "done");
  fs.mkdirSync(path.join(dataDir, "runs", run.id), { recursive: true });
  fs.writeFileSync(path.join(dataDir, "runs", run.id, "run.json"), JSON.stringify(run));
  const loaded = store.loadRun(run.id)!;
  assert.equal(loaded.phases.length, store.PHASES.length);
  assert.ok(loaded.phases.some((p) => p.key === "slicing"));
});
