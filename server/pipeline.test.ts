// Drives the real pipeline end to end with a fake `claude` CLI (server/test-support/fake-claude.mjs).
import { test, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { writeRun, WBS } from "./test-fixtures.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "council-pipeline-"));
const logFile = path.join(dataDir, "fake-claude.log");
process.env.COUNCIL_DATA_DIR = dataDir;
process.env.COUNCIL_CLAUDE_BIN = path.join(here, "test-support", "fake-claude.mjs");
process.env.FAKE_CLAUDE_LOG = logFile;

let store: typeof import("./store.js");
let pipeline: typeof import("./pipeline.js");
let report: typeof import("./report.js");
before(async () => {
  store = await import("./store.js");
  pipeline = await import("./pipeline.js");
  report = await import("./report.js");
});

const calls = () => (fs.existsSync(logFile) ? fs.readFileSync(logFile, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
async function waitFor(id: string, ms = 60_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const r = store.loadRun(id)!;
    if (!pipeline.isActive(id) && ["done", "failed", "cancelled", "awaiting_answers"].includes(r.status)) return r;
    await new Promise((res) => setTimeout(res, 100));
  }
  throw new Error(`run ${id} didn't finish`);
}

test("an old run interrupted at the red team resumes through slicing, reusing finished steps", async () => {
  fs.rmSync(logFile, { force: true });
  const dir = writeRun(dataDir, "resume-old", { mode: "full", noSynthesis: true });
  // Shape it like a pre-slicing run that stopped while the red team was running.
  const runFile = path.join(dir, "run.json");
  const r = JSON.parse(fs.readFileSync(runFile, "utf8"));
  const done = ["intake", "questions", "specialists", "consolidation", "estimation", "reconcile"];
  r.status = "interrupted";
  r.phases = [...done, "redteam", "synthesis"].map((k) => ({ key: k, label: k, status: done.includes(k) ? "done" : k === "redteam" ? "active" : "pending" }));
  fs.writeFileSync(runFile, JSON.stringify(r));
  fs.writeFileSync(path.join(dir, "context", "answers.md"), "# Client answers\n");

  pipeline.startRun("resume-old");
  const run = await waitFor("resume-old");
  assert.equal(run.status, "done", run.error);

  const roles = calls().map((c) => c.role);
  for (const cached of ["requirements-analyst", "delivery-lead", "estimator-bottom-up", "estimator-delivery", "estimator-skeptic"]) {
    assert.ok(!roles.includes(cached), `${cached} was re-run instead of reused`);
  }
  assert.equal(roles.filter((x) => x === "product-owner").length, 1);
  // Order: slicing runs before the red team, and the chair after both.
  assert.ok(roles.indexOf("product-owner") < roles.indexOf("red-team"));
  assert.ok(roles.indexOf("red-team") < roles.indexOf("tech-lead-chair"));

  // The Product Owner was given exactly the estimated items, and placed them all.
  const poPrompt = calls().find((c) => c.role === "product-owner")!.prompt;
  for (const w of WBS) assert.match(poPrompt, new RegExp(`^- ${w.id}: `, "m"));
  const rep: any = report.buildReport(run);
  assert.equal(rep.slicing.unassigned.length, 0);
  assert.deepEqual([...rep.slicing.slices[0].itemIds].sort(), WBS.map((w) => w.id).sort());

  assert.equal(run.phases.find((p) => p.key === "slicing")?.status, "done");
  assert.ok(run.addedPhases?.includes("slicing"));
  assert.ok(rep.slicing.warnings.some((w: string) => w.includes("started before release slicing existed")));
});

test("a new run goes through every phase, including slicing, in order", async () => {
  fs.rmSync(logFile, { force: true });
  const created = await store.createRun({ title: "Fresh", mode: "quick", notes: "Build a booking app.", files: [] });
  pipeline.startRun(created.id);
  const run = await waitFor(created.id);
  assert.equal(run.status, "done", run.error);
  assert.deepEqual(run.phases.map((p) => p.key), store.PHASES.map((p) => p.key));
  for (const p of run.phases) assert.ok(["done", "skipped"].includes(p.status), `${p.key} is ${p.status}`);
  assert.equal(run.phases.find((p) => p.key === "slicing")?.status, "done");
  assert.equal(run.addedPhases, undefined, "a new run has no added phases");
  const roles = calls().map((c) => c.role);
  assert.ok(roles.indexOf("estimator-bottom-up") < roles.indexOf("product-owner"));
  assert.ok(roles.indexOf("product-owner") < roles.indexOf("red-team"));
  assert.ok(fs.readFileSync(path.join(dataDir, "runs", created.id, "context", "house.md"), "utf8").includes("**Release slices:**"));
});
