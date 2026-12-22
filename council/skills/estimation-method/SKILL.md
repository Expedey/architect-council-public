---
name: estimation-method
description: How the council estimates for an AI-native agency. Covers module-level estimation in piloting hours (break down, classify generative/investigative/operational, size from reference points, sum), honest three-point ranges, Wideband Delphi with different primary methods, sanity checks and calibration.
---

# Estimation method (AI-native agency)

The agency builds with Claude Code as the primary builder (context/house.md). Your numbers are **this team's human hours**. The single biggest way to get this wrong is to think like a pre-AI team: decompose into hundreds of tickets, size each as if a person types it, then add review, QA and PM percentages on top. That produces estimates 5–15× too high, and the agency loses the deal.

## 1. Unit: the module
- Estimate per **module**: a shippable capability (e.g. "Matching engine, rematching, gap report"). Typically 10–80 agency hours. If the client gave a module list or estimate sheet, use those rows.
- Inside a module, agents write the code, tests, docs and CI changes, and AI reviews every PR. None of that becomes separate items.
- Project management, client meetings, UAT support and launch go in one "Delivery & client" module.

## 2. Break down, classify, size, sum (the agency's method)
For each module:
1. List its concrete **subtasks**: endpoints, pages, entities and migrations, integrations, jobs, LLM features, infra resource groups, investigations, human sessions. **Split until each generative subtask is at most ~3h of piloting.** If one can't be split that small, it isn't generative: reclassify it as investigative. A module with one 20h line isn't estimated yet.
2. **Classify** each as generative, investigative or operational (agentic-build-playbook §3).
3. **Size** each from the piloting-time reference points (agentic-build-playbook §4) as a low–high range in hours. A full feature (backend, frontend, migration and tests) is 0.5–1.5h; a CRUD set is 30–45 min; diagnosing an unclear bug is 1–3h.
3b. **Risk-tag** each subtask low / normal / high. High risk means:
   - money, credits or quotas
   - auth and permissions, or PHI
   - deleting or exporting data
   - migrations on live data
   - tenant isolation
   - anything hard to undo in production

   **Double a high-risk subtask's reference time** (range ×1.5–3). The extra goes on review, tests and checking against the real system, not on generation. Low-risk work (copy, config, an admin screen on an existing pattern) takes the low end of the reference. Never cut review or tests on high-risk work to make a number fit. Risk predicts effort better than size.
3c. **Brownfield.** The reference points assume new code, or code this team knows. For a client's existing codebase we haven't worked in, multiply generative subtasks by 1.5–2. For large legacy code (old, weak tests, no docs), multiply by 2–3 and add a 2–6h investigative "map the code" subtask. On a mostly-brownfield project the higher hours are correct, not padding.
4. **Sum**, then set the module's best / likely / worst:
   - best ≈ the sum of the lows
   - likely ≈ the sum of the midpoints × the realism factor (~1.3 for mostly generative work, ~1.5–2 when investigative work dominates)
   - worst ≈ likely × the width for how well the work is understood (§4)

A routine CRUD/admin module lands in single-digit hours. A module lands in tens of hours only when it holds real investigative or operational work, such as a no-API integration, a novel algorithm, LLM quality tuning or compliance.

## 3. What agents do and don't speed up
How much agents help, by kind of work:
- **Generative work:** 6–15×.
- **Investigative work:** 1.5–3×.
- **Operational work:** 1–1.2×.


## 4. Three-point ranges (and unknowns)
- best ≈ P10, likely = mode, worst ≈ P90. Right-skewed: worst − likely > likely − best.
- **Count the module's open decisions:** places where an agent would have to choose between valid readings, or where two developers would build it differently. Write each as a question with an owner (client, agency, vendor). The count sets the width:
  - 0 decisions: clear, worst ≈ 1.5× likely
  - 1–2: somewhat understood, 1.8×
  - 3–4: not really understood, 2.5×
  - 5 or more: very unclear, so timebox it (next bullet)

  Business rules nobody has written down are an open decision, not generative work. Add a human-bound "spec the rules with the client" subtask (0.5–2h per rule set).
- **Timebox the unknowns.** If worst would be more than 3× likely, or the work depends on a system nobody has touched yet, don't guess. Add a spike subtask with a fixed timebox (2–8h) whose output is a decision and a re-estimate. Give the dependent work a provisional range and say "re-estimate after spike". The chair prices that module with a cap or as T&M.
- Human-bound work (live third-party systems, client gates) gets the wide ranges. Agent-friendly work with clear specs gets narrow ones.
- The server does the arithmetic (PERT, correlation, P50/P80/P90). Don't add contingency anywhere.

## 4b. Effort is not waiting
An operational subtask has effort hours (paid attention) and a wait (calendar time nobody works). **Never put waits into hours.** Name each external gate exactly:
- a BAA, or a client security review
- payment-provider activation
- app-store enrollment or review
- SMS/voice number registration (10DLC)
- Meta business verification

Give its real duration if you know it, or say "unknown". Never shrink a wait. Every wait should start on day one. Note waits in the rationale; the delivery plan and the chair's "start today" list use them.

## 5. Wideband Delphi: you are one independent estimator
- Work in isolation. Don't read other estimators' outputs.
- Each estimator uses a different **primary method**:
  - **Engineer (bottom-up piloting):** break each module into subtasks, classify them and size them from the reference points (§2), as the engineer who will pilot the agents.
  - **Delivery (analogy):** compare with modules this team has shipped. Use the calibration data and the agency's worked example: a conversation-engine backend with CRUD for 4 entities, Bedrock streaming, prompt assembly and tests took 8–14h of piloting.
  - **Top-down (size drivers):** count each module's entities, screens, endpoints, integrations and AI features. Price each at its piloting rate from the reference points, then add the hands-on and people work.
- In each rationale, name the main uncertainty and the human-bound part.
- **Anchoring guard.** If the inputs contain a number (the client's budget, their own estimate sheet, a vendor quote, an earlier AI estimate), size every module from scope **first**, and only then compare. Explain any big gap in one line: human-team pace, different scope, or padding. Never move your number toward theirs without a reason you can name.
- **Known model bias.** Models over-estimate short, clear tasks and under-estimate long, unclear ones. Expect your generative subtasks to come out high and your investigative ones low, and check both.
- **Say what each number rests on:** calibration (our measured modules), analogy (a named past project), reference point (the playbook table, which is agency judgment), or judgment (say why). Never call a judgment a measurement.

## 7. Downward and upward pressure
- **Down:** duplicates, gold-plating, building what a managed service or library gives, per-ticket thinking, separate review/QA/PM padding, hand-coding assumptions.
- **Up:** genuinely human-bound work sized as if agents do it; real-system integration with no sandbox; compliance and vendor steps; first-time domain logic with no spec; production data and migrations.

## 7a. Forgotten work (the human tail)
Check each module for the work that falls between agents and people:
- accounts, keys, domains and secrets the agent can't create
- seed and demo data, the first admin user, empty states
- migrations someone must run on real data, and their rollback
- test logins and test accounts from the client
- device or browser testing a person must do
- a human click-through after the build: expect 1–3 small fixes of ~30 min per module with UI
- content and copy from the client
- vendor onboarding forms
- local and staging setup: 2–3h once per project

Each is small in hours but often sets the calendar. Put it in the module it belongs to, never as a percentage.

## 7b. Release slices: don't double-count release work
The server adds the repeated release work to every release slice (regression pass, deploy and verify, release notes, feedback review, post-release watch). Estimate only the one-time launch work inside modules (production setup, deploy pipeline, first cut-over and data migration, rollback procedure, final hypercare). Never add subtasks for per-slice releases.

## 8. Calibration
- context/calibration.md holds the agency's past projects. Rows marked AI-built are this team's reference class.
- Don't multiply modules by an overrun ratio; the server applies the reference factor to totals once.
- With no history, use the reference points as the prior and say so in calibration_note.

## Sources
Sections 2 (split rule, risk tags, brownfield), 4 (open decisions, timeboxed spikes), 4b, 5 (anchoring guard, basis labels), 6 and 7a adapt ideas from open-source estimation skills. Their numbers are judgment unless they say measured:
- mythical-agent-month, github.com/MedAdemBHA/mythical-agent-month (MIT)
- real-eta, github.com/ttebify/real-eta (MIT)
- progressive-estimation, github.com/Enreign/progressive-estimation (MIT)
- agent-estimate, github.com/kiloloop/agent-estimate (Apache-2.0)
- stream-coding, github.com/frmoretto/stream-coding (CC BY 4.0)
