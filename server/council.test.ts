import { test, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "council-settings-"));
process.env.COUNCIL_DATA_DIR = dataDir;
let council: typeof import("./council.js");
before(async () => { council = await import("./council.js"); });

test("settings saved before slicing load with the new defaults", () => {
  fs.writeFileSync(path.join(dataDir, "settings.json"), JSON.stringify({ concurrency: 2, currency: "EUR" }));
  const s = council.getSettings();
  assert.equal(s.concurrency, 2);
  assert.equal(s.teamSize, 3);
  assert.equal(s.focusedHoursPerWeek, 30);
  assert.equal(s.releaseFixedHours, 6);
  assert.equal(s.releasePct, 8);
  assert.equal(s.slice1MaxShare, 0.4);
});

test("capacity and release settings are clamped on save", () => {
  const s = council.saveSettings({ teamSize: -2, focusedHoursPerWeek: 500, releaseFixedHours: Number.NaN, releasePct: 99, slice1MaxShare: 0 });
  assert.equal(s.teamSize, 0);
  assert.equal(s.focusedHoursPerWeek, 60);
  assert.equal(s.releaseFixedHours, 6);
  assert.equal(s.releasePct, 50);
  assert.equal(s.slice1MaxShare, 0.1);
});

test("role overrides keep only valid fields and known knowledge packs", () => {
  const s = council.saveSettings({
    roleOverrides: {
      "backend-lead": { prompt: "  Custom prompt  ", skills: ["agentic-build-playbook", "not-a-pack"], model: "sonnet" },
      "qa-lead": { prompt: "   " },
    } as any,
  });
  assert.deepEqual(s.roleOverrides["backend-lead"].skills, ["agentic-build-playbook"]);
  assert.equal(s.roleOverrides["backend-lead"].model, "sonnet");
  assert.equal(s.roleOverrides["qa-lead"], undefined, "an override with only a blank prompt is dropped");
});

test("a tuned role uses the edited prompt and packs, and always keeps council-standards", () => {
  const role = council.loadRoles().find((r) => r.name === "backend-lead")!;
  const s = council.saveSettings({ roleOverrides: { "backend-lead": { prompt: "Edited body", skills: ["estimation-method"] } } as any });
  const tuned = council.tunedRole(role, s);
  assert.equal(tuned.body, "Edited body");
  assert.deepEqual(tuned.skills, ["council-standards", "estimation-method"]);
  const plain = council.tunedRole(role, council.saveSettings({ roleOverrides: {} }));
  assert.equal(plain.body, role.body);
  assert.deepEqual(plain.skills, role.skills);
});
