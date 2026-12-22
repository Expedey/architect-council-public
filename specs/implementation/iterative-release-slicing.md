# Implementation: Product Owner agent and iterative release slicing

- **Source plan:** `specs/plans/iterative-release-slicing.md` (approved 2026-12-22, including the recommendations on Q2–Q5)
- **Tickets:** none (no ticket id given)
- **Branch:** `feat/iterative-release-slicing`
- **Toolchain:** Node 20.19.5 (see plan §6b; Node 22.9 can't build)

## Architecture decisions

1. **The slice maths go in a new pure module, `server/slices.ts`.** It has no fs and no settings imports, so it's unit-testable. `report.ts` calls it and passes:
   - the final items
   - a `roll(subset)` callback, which reuses the existing roll-up (correlation, AI conversion, overheads, reference factor)
   - the settings numbers
2. **The release line is deterministic and added outside `roll`.**
   - `release(slice) = (fixed + pct/100 × roll(slice).dev) × refFactor`, where `dev` is the AI-converted expected development hours of the slice's items.
   - The release line is a fixed amount with no σ, so it adds equally to P50 and P80.
   - **Cumulative** P50/P80 for slices 1..k = `roll(union of items 1..k)` plus the sum of their release lines.
3. **Calendar weeks** = `ceil(hours / (teamSize × focusedHoursPerWeek) × 2) / 2`. If capacity is ≤ 0, the result is `null`.
4. **The chair amends slices through item assignments only.**
   - `slice_assignments: [{ item_id, slice_id | "backlog", reason }]` covers both moving existing items and placing new ones.
   - `slicing_ruling_md` records what the chair changed and why.
   - The chair doesn't rename or reorder slices; that stays with the Product Owner. This keeps the chair's output compact (plan risk on schema growth).
5. **`slice1_definition_md` (new chair field) replaces `mvp_definition_md`** when slices exist. The old field stays in the schema for old runs and as a fallback.
6. **Phase normalisation.** New `normalizePhases(run)` in `store.ts`:
   - rebuilds `run.phases` in `PHASES` order
   - keeps existing statuses and timings
   - adds missing phases as `pending`
   - if a later phase is already `done` or `skipped`, marks the missing phase `skipped`. A completed old run therefore shows "Skipped", not a pending step.

   It's called in `startRun` before driving the run, and in `GET /api/runs/:id`, so old runs display consistently.
7. **Tests** use `node --import tsx --test server/*.test.ts`, with no new dependency. Fixture tests set `COUNCIL_DATA_DIR` to a temp directory before importing server modules dynamically, because `paths.ts` reads it at import time.
8. **The Product Owner** runs on Opus with high effort, under a new phase key `slicing` and the step key `product-owner`. Its output is `out/slicing.json`. In Quick mode, the existing `modeOverride` default branch gives it medium effort.

## Changed / new files

```
council/agents/product-owner.md                 NEW
council/skills/iterative-delivery/SKILL.md      NEW
council/skills/council-standards/SKILL.md       launch work vs per-slice release
council/skills/estimation-method/SKILL.md       same, in overheads + forgotten work
council/skills/ai-era-delivery/SKILL.md         §6/§8: slices lead, tiers = scope cuts
council/skills/requirements-elicitation/SKILL.md  product-launch questions
council/skills/red-team-playbook/SKILL.md       slicing lens
council/agents/tech-lead-chair.md               rules on slices
server/schemas.ts                               slicingSchema; redteam + rulings fields
server/store.ts                                 PHASES += slicing; normalizePhases()
server/council.ts                               Settings fields + defaults + clamps
server/pipeline.ts                              slicing step; prompts for estimators, reconcile, red team, chair, operations editor; house context capacity; normalizePhases on start
server/index.ts                                 normalizePhases on GET run
server/slices.ts                                NEW pure slice validation + maths
server/report.ts                                depends_on on items; call slices; warnings; markdown
server/slices.test.ts                           NEW unit tests
server/report.test.ts                           NEW fixture tests (old run, new run, phases)
package.json                                    "test" script
web/src/lib/api.ts                              Settings type
web/src/pages/Settings.tsx                      delivery capacity & release card
web/src/pages/Council.tsx                       slicing phase
web/src/pages/RunPage.tsx                       GROUPS + outName
web/src/components/RoleIcon.tsx                 icon + hue
web/src/components/AgentOutput.tsx              slicing renderer
web/src/components/ReleaseSlices.tsx            NEW report section
web/src/components/Report.tsx                   section, nav, Slice 1 card
README.md                                       pipeline table, slicing, settings, tests
```

## Phases

Each phase ends with typecheck, plus tests where they exist, then a commit through `/create-commit` and a push to `origin feat/iterative-release-slicing`.

### Phase 1 — Foundation: settings, phases, test runner · Status: done

**Files:**
- `server/council.ts`
- `server/store.ts`
- `server/index.ts`
- `server/pipeline.ts` (start only)
- `package.json`
- `web/src/lib/api.ts`
- `server/report.test.ts` (phases part)

**Change shape:**
- `Settings` gains these fields, defaulted in `DEFAULT_SETTINGS` and clamped in `saveSettings`:

  | Field | Default | Clamp |
  |---|---|---|
  | `teamSize` | 3 | 0–50 |
  | `focusedHoursPerWeek` | 30 | 0–60 |
  | `releaseFixedHours` | 6 | 0–80 |
  | `releasePct` | 8 | 0–50 |
  | `slice1MaxShare` | 0.4 | 0.1–0.9 |

  `getSettings` already merges the defaults.
- `PHASES` gets `{ key: "slicing", label: "Slicing" }` after reconcile.
- Export `normalizePhases(run): boolean`, which returns whether anything changed.
- Call `normalizePhases` in `startRun` (and save if it changed). Call it in `GET /api/runs/:id` and `GET /api/runs` (view only, no write needed).
- The `test` script: `node --import tsx --test server/*.test.ts`.

**Validation:**
- typecheck
- a test that an old 8-phase `done` run normalises to 9 phases with `slicing` marked `skipped`
- a test that an old run interrupted at `redteam` gets `slicing` `pending`

### Phase 2 — Knowledge: Product Owner role + skills · Status: done

**Files:**
- `council/agents/product-owner.md`
- `council/skills/iterative-delivery/SKILL.md`
- `council-standards`, `estimation-method`, `ai-era-delivery`, `requirements-elicitation`, `red-team-playbook` (skill edits)
- `tech-lead-chair.md`

**Change shape:**
- The role's frontmatter:
  - `model: opus`, `effort: high`
  - read-only tools
  - `phase: slicing`, `icon: Milestone`, `order: 35`
  - `skills: council-standards, iterative-delivery, estimation-method`
- The `iterative-delivery` skill covers:
  - iterative vs incremental
  - what "live" means
  - the walking skeleton
  - launch-gating safety in slice 1
  - contracts that are expensive to change go early
  - "visible, then trusted"
  - splitting patterns
  - learning goal and success signal
  - slice size vs release overhead
  - reorderable flags
  - backlog discipline
  - the client message style
  - worked SureShip-style example, anonymised
- Skill edits as listed in plan §6b and §3.

**Validation:**
- Frontmatter parses: `loadRoles()` lists `product-owner` with phase `slicing`, checked with a tsx one-liner.
- `loadSkill('iterative-delivery')` is non-empty.

### Phase 3 — Pipeline + schemas · Status: done

**Files:**
- `server/schemas.ts`
- `server/pipeline.ts`

**Change shape:**
- `slicingSchema` with these fields:
  - `slices[]`: `{ id, name, outcome, users, release_type: live_all|live_pilot|shadow, learning_goal, success_signal, item_ids[], reorderable, client_decisions[{decision, needed_by}], why_here }`
  - `backlog[]`: `{ item_id, reason }`
  - `slicing_notes_md`
  - `client_message_md`
- `redTeamSchema` gains `slicing_challenges[]`: `{ slice_id, issue, suggestion }`.
- `rulingsSchema` gains:
  - `slice_assignments[]`: `{ item_id, slice_id, reason }`
  - `slicing_ruling_md`
  - `slice1_definition_md`
- New step 6b, between reconcile and red team:
  - phase `slicing`
  - key `product-owner`
  - output `slicing`
  - prompt names the input files (reconcile, or the single estimate in Quick mode, plus the consolidation for depends_on)
- `writeContext` adds team capacity and the release overhead to `house.md`.
- Prompt changes:
  - Estimators and reconcile: exclude per-slice release work.
  - Red team: read `out/slicing.json`.
  - Chair: rule on slices and assign every new item to a slice. The MVP check becomes a scope-cut check, and the chair writes `slice1_definition_md`.
  - Operations editor: `delivery_plan_md` follows the final slices.

**Validation:**
- typecheck
- schema sanity: `JSON.stringify` of each schema succeeds, and the `required` keys match the properties

### Phase 4 — Server slice maths + report · Status: done

**Files:**
- `server/slices.ts`
- `server/report.ts`
- `server/slices.test.ts`
- `server/report.test.ts`

**Change shape:**
- `finalizeSlices(slicing, rulings, itemIds, deps)` returns:
  - `{ slices, backlog, unassigned, issues }`
  - `issues` holds codes plus messages: `unknown_id`, `duplicate`, `unassigned`, `empty_slice`, `dependency`, `no_learning_goal`, `no_live_slice`
  - Chair assignments are applied in order, so the last one wins. A conflicting move is flagged.
- `sliceMetrics(final, roll, opts)` returns:
  - per slice: `p50`, `p80`, `release`, `cumP50`, `cumP80`, `weeksP50`, `weeksP80`, `cumWeeks`
  - `firstUsers`
  - `slicingCost` (hours and %)
  - warnings: slice 1 share, thin slices, more than 12 slices
- `report.ts`:
  - add `dependsOn` to `FinalItem` from the WBS
  - when `out/slicing.json` exists, build `report.slicing`
  - when slices exist, replace the MVP-share warning with the slice-1 warning
  - add the totals `firstUsers` and `allSlices`
  - `reportMarkdown` gets a Release slices section, the backlog and the client message

**Validation:**
- Unit tests for every plan success criterion (2–5).
- Fixture report test: a new run with slicing shows coverage and totals. An old run without slicing gives `report.slicing` as `undefined` and no throw.
- Changing settings changes the slice numbers (criterion 6).

### Phase 5 — UI · Status: done

**Files:**
- `RoleIcon.tsx`, `Council.tsx`, `RunPage.tsx`, `AgentOutput.tsx`
- `ReleaseSlices.tsx`, `Report.tsx`
- `Settings.tsx`

**Change shape:**
- `Milestone` icon and the `slicing` hue.
- Council phase label: "Product & release slicing".
- Run page: the group "Product owner", and `outName` maps `product-owner` to `slicing`.
- `AgentOutput` renders the slices list.
- `ReleaseSlices` shows:
  - headline stats (first users, all slices, slicing cost)
  - slice cards (outcome, users, release badge, learning goal and signal, hours and weeks, reorderable, decisions, expandable items)
  - backlog
  - issues and warnings
  - the client message with a copy button
- `Report` adds a `slices` nav entry after "Recommended approach". The "Presenting the price" card shows "Slice 1: first launch" when `slice1_definition_md` exists.
- `Settings` gets a "Delivery capacity & releases" card.

**Validation:**
- typecheck
- `vite build`

### Phase 6 — Docs · Status: done

**Files:**
- `README.md`

**Change shape:**
- the pipeline table gets the Slicing row
- a "Release slices" section
- the new settings
- `npm test`
- the Node 20.19 / ≥22.12 note

**Validation:** proofread against the code.

### Phase 7 — Code review + remediation · Status: done

- Run `production-code-review` on `main..feat/iterative-release-slicing`.
- The report goes to `specs/code-reviews/code-review-iterative-release-slicing-<timestamp>.md`.
- Fix the confirmed findings in follow-up commits, and re-run tests and typecheck.
- Findings that are justified but not fixed are recorded in the review file.

### Phase 8 — Live end-to-end run · Status: pending (needs user OK)

A real Quick review on a small sample scope, to check plan success criteria 1 and 8 (a real `slicing.json` and `slicing_challenges`). It uses the user's Claude subscription, so it only runs on the user's go-ahead.

## Rollback

- All changes are on the feature branch. Reverting the merge restores the previous behaviour.
- Runs created with the slicing phase stay readable after a rollback:
  - `run.phases` has an extra entry, which the old UI renders generically.
  - `out/slicing.json` is ignored.
- No data migrations.

## Open risks

- **LLM slicing quality** can only be judged on a live run (phase 8).
- **Chair output size grows.** This is mitigated by compact fields.
