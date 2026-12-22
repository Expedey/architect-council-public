#!/usr/bin/env node
// A stand-in for the `claude` CLI in pipeline tests (pointed to by COUNCIL_CLAUDE_BIN).
// It logs which role ran and with what prompt, then prints one stream-json "result" line whose
// structured_output satisfies the --json-schema it was given. No network, no model.
import fs from "node:fs";

const args = process.argv.slice(2);
const arg = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const schema = JSON.parse(arg("--json-schema") ?? "{}");
const role = (arg("--append-system-prompt-file") ?? "").split("/").pop()?.replace(/\.system\.md$/, "") ?? "";
const prompt = fs.readFileSync(0, "utf8");

/** The smallest value that satisfies a schema: first enum value, empty arrays, filled required keys. */
function fill(s) {
  if (s?.enum) return s.enum[0];
  switch (s?.type) {
    case "object": return Object.fromEntries((s.required ?? Object.keys(s.properties ?? {})).map((k) => [k, fill(s.properties[k])]));
    case "array": return [];
    case "string": return "fake";
    case "number": case "integer": return 1;
    case "boolean": return false;
    default: return null;
  }
}

let out = fill(schema);
if (role === "product-owner") {
  // Place every item the server listed in the prompt ("- ID: title (area)") in one live slice.
  const ids = [...prompt.matchAll(/^- ([A-Za-z0-9_.-]+): /gm)].map((m) => m[1]);
  out = { ...out, slices: [{ id: "S1", name: "First launch", outcome: "Users can do the core job", users: "Pilot users", release_type: "live_pilot", learning_goal: "Do they use it?", success_signal: "Weekly use", item_ids: ids, reorderable: false, client_decisions: [], why_here: "Core journey" }] };
}

if (process.env.FAKE_CLAUDE_LOG) fs.appendFileSync(process.env.FAKE_CLAUDE_LOG, JSON.stringify({ role, prompt }) + "\n");
process.stdout.write(JSON.stringify({ type: "result", subtype: "success", is_error: false, result: "", structured_output: out, usage: { input_tokens: 1, output_tokens: 1 } }) + "\n");
