# Plan: Product Owner agent and iterative release slicing

- **Status:** Draft, for review
- **Primary ticket:** none yet (see Open questions)
- **Date:** 2026-12-22

## 1. Objective

Make every Architect Council review answer the product owner's question: **"What can real users use first, what do we learn from it, and what goes live next?"**

Today the council produces one MVP plus "the rest". That's the *incremental* half of the Mona Lisa picture, and it leads to a single big launch weeks later. The council should instead propose an ordered set of **release slices**. Each slice goes fully live to real users and has a learning goal. Its hours and calendar weeks are computed by the server, not guessed by the LLM.

This came from client feedback on SureShip. The product owner asked for "an agile approach for the phases… have each slice go fully live… this way it doesn't take four weeks to get something in the market". Re-cut into 10 slices, SureShip went from about 4 weeks to 4–5 weeks of total effort, but customers could start in week 1. The council should produce that kind of plan, and be honest about the cost, without being asked.

### Who uses it and what they get

| Who | What they need | What they get |
|---|---|---|
| Agency lead (the user) | A plan they can defend to a product owner and price per slice | A release-slices section with per-slice and cumulative P50/P80, time to first users, and the cost of slicing |
| Client / product owner | To see value early and steer with real feedback | Plain-language slices: what users can do, who it's for, what we'll learn, and which slices can be reordered |
| Delivery team | A buildable order that respects dependencies | Every work item assigned to exactly one slice, with dependency order checked |

### Decisions already made

1. **Slices are the primary delivery output.**
   - Slice 1 replaces the MVP as the headline "first launch".
   - The `mvp` / `full` / `optional` tiers stay only for the "what if we cut scope" scenarios.
2. **Team capacity setting.** Settings gains team size and focused hours per engineer per week, so the server can turn hours into calendar weeks.
3. **Release overhead is added by the server, per slice.**
   - Default: 6 h fixed plus 8% of the slice's build hours, both configurable.
   - Estimators must not also price deploy and release work.

### Scope

**In scope:**
- A new Product Owner role and an `iterative-delivery` skill
- A new pipeline step with a schema
- Server-side validation and maths
- Changes to the red team, chair, delivery-plan editor and intake
- Report UI and Markdown export
- Settings fields
- Tests for the validation and maths

**Out of scope:**
- Re-slicing interactively in the UI (dragging items between slices)
- Tracking slices after the review (a delivery tracker)
- Pricing per slice in a currency beyond what the existing rate settings already allow
- Changing the AI multipliers

## 2. User flow

1. **New review.** Unchanged: the user uploads a scope or notes and picks Full or Quick.
2. **Clarifying questions.** The Requirements Analyst may now include product-launch questions when they pass the existing relevance test:
   - Who are the first users?
   - Is there a pilot customer?
   - Are there launch deadlines or events?
   - What does the client most need to learn?

   Each question keeps a default assumption, so skipping still works.
3. **Live run page.** A new phase, **Slicing**, appears between Reconcile and Red team, with a **Product Owner** agent card. Its live activity and output are viewable like any other agent's.
4. **Report.** A new **Release slices** section appears near the top, after the executive summary and estimate:
   - **Headline numbers:**
     - first users in about N weeks (P50) to M weeks (P80)
     - all slices in X to Y weeks
     - slicing adds Z hours (W%) compared with a single launch
   - **Timeline of slice cards.** Each card shows:
     - the slice name
     - what users can do once it's live
     - who it's for
     - how it's released: everyone, pilot or flag, or shadow
     - its learning goal and success signal
     - slice P50/P80 hours
     - cumulative weeks
     - whether it can be reordered
     - client decisions needed
     - its items (expandable)
   - **Backlog / later:** items deliberately left out of every slice, each with a reason.
   - **Client message draft:** a short, copy-paste message to the product owner that lists the slices in order and ends by asking whether the order works. It leaves out hours and weeks, because the report shows the server's numbers right next to it.
   - **Scope scenarios** (MVP / full / optional) stay, but lower down and labelled as scope-cut options.
   - **The "MVP" card** in the pricing area becomes "Slice 1: first launch".
5. **Markdown export.** Includes the Release slices section and the client message.
6. **Settings.** New fields:
   - team size
   - focused hours per engineer per week
   - fixed release hours per slice
   - release overhead as a percentage
7. **Old reviews.** Reviews created before this feature still open and render as before. There is no Release slices section, and the old MVP card still shows.

## 3. Technical flow

### Pipeline

```
Intake → Clarify → Specialists → Work breakdown → Delphi estimates → Reconcile
  → Slicing (Product Owner, NEW) → Red team → Synthesis (chair + editors) → Report
```

**Slicing step**
- **Inputs:**
  - the reconciled items (or, in Quick mode, the single estimator's items)
  - the work breakdown with `depends_on`
  - the intake and the client's answers
  - specialist drafts as needed
  - the house context, including team capacity
- **Output:** `out/slicing.json`. It is cached like every other step, so a resume doesn't re-run it.
- **Model:** Opus with high effort by default. Quick mode uses medium effort, matching the other roles in Quick mode.

**Slicing output, conceptually**
- Ordered slices. Each one has:
  - an id and a name
  - a user-facing outcome
  - target users
  - release type: `live_all`, `live_pilot` or `shadow`
  - a learning goal and a success signal
  - the work item ids it includes
  - whether it can be reordered
  - client decisions needed, with a by-when
  - a short rationale for its position
- A backlog list of item ids, each with a reason.
- Slicing notes: the principles applied and the trade-offs made.
- A draft client message.

**Red team.** Receives `out/slicing.json` and returns `slicing_challenges`. Examples:
- slice 1 isn't really launchable
- launch-gating security has been deferred
- a slice has no learning goal
- slices are too thin to be worth their release overhead
- a contract that is expensive to change is left until late

**Chair**
- Rules on the slice plan: accepts or amends it, and records the ruling as it does for conflicts.
- Must give a slice (or the backlog) for every new item it adds, including red-team missing work.
- The chair's slice amendments override the Product Owner's.
- `mvp_definition_md` is replaced in meaning by slice 1. The chair writes the slice-1 definition.

**Delivery-plan editor.** Writes `delivery_plan_md` from the final slices and the server's calendar numbers, instead of inventing phases.

### Server maths (in report building, so it is recomputed on every view like the rest of the report)

1. **Final slice plan.** The Product Owner's slices, with the chair's amendments and the chair's new-item assignments applied.
2. **Validation.** The results are stored in the report and shown as warnings. They never crash the report.
   - **Coverage:** every final item is in exactly one slice or the backlog.
     - An item that is missing is assigned to an "Unassigned" bucket and flagged.
     - An item in two slices stays in the earliest one and is flagged.
   - **Unknown ids** (in a slice but not a final item) are dropped and flagged.
   - **Dependency order:**
     - An item in slice *k* that depends on an item in a later slice or the backlog is flagged as a dependency violation.
     - Dependencies on unknown ids are ignored.
     - The server warns. It does not reorder.
3. **Per-slice hours** use the existing roll-up (correlation, AI conversion, overheads, reference factor) over that slice's items. On top of that, the server adds a **release overhead line**:

   `fixed_hours + pct × slice build hours (AI-converted expected)`

   This line is effort, so it is included in P50/P80, and it scales by the reference factor like other hours.
4. **Cumulative** P50/P80 for slices 1..k come from rolling up the union of items in slices 1..k, plus the sum of their release lines. Summing per-slice P80s would overstate the total, because P80s don't add.
5. **Calendar weeks** = hours ÷ (team size × focused hours per week), rounded up to half-weeks. The server computes this for slice 1 ("time to first users") and cumulatively for each slice, at P50 and P80.
   - If team capacity isn't set, it shows hours only, with a prompt to set capacity.
   - This is a simple capacity model. It doesn't account for limits on how much work can run in parallel or for client gates. The report says so, and those gates appear as slice decisions.
6. **Cost of slicing** = total with release lines minus total without them, as hours and as a percentage.
7. **Warnings:**
   - Slice 1 is more than 40% of total hours. The threshold is configurable and replaces the old 65% MVP warning when slices exist.
   - A slice's release overhead is more than 30% of its build hours, meaning the slices are too thin.
   - More than 12 slices.
   - The Unassigned bucket is not empty.
   - There are dependency violations.
   - A slice has no learning goal.

### Estimator double-count guard

The estimator and reconcile prompts, and the `estimation-method` skill, state that deploy, release, release notes and post-launch watch work are added by the server per slice and must not be included in overheads or items.

The reconcile step's existing general overheads (PM, comms and so on) stay as they are.

## 4. Requirements

### Functional

- **F1.** A new `product-owner` role in `council/agents/`. It uses the `council-standards`, `iterative-delivery` and `estimation-method` skills, and has the same read-only tools as the other roles.
- **F2.** A new `iterative-delivery` skill covering:
  - vertical slices that go live
  - slice 1 as a walking skeleton
  - launch-gating safety work in slice 1
  - contracts that are expensive to change designed early
  - "visible, then trusted" (shadow) slices
  - splitting patterns: workflow step, user type, data variation, simple rules first
  - a learning goal and success signal per slice
  - avoiding over-thin slices
  - marking which slices can be reordered
- **F3.** A new pipeline phase, `slicing`, between reconcile and red team. It runs in both Full and Quick modes.
- **F4.** Structured output validated by a JSON schema, like the other steps.
- **F5.** The red team's schema gains `slicing_challenges`.
- **F6.** The chair's schema gains slice rulings and slice assignments for new items. The chair writes the slice-1 definition.
- **F7.** The delivery-plan editor brief references the final slices and the calendar numbers.
- **F8.** The intake guidance includes product-launch questions, subject to the existing relevance test and the limit of 8 questions.
- **F9.** Report building computes the final slices, validation results, per-slice and cumulative P50/P80, release lines, calendar weeks, cost of slicing and warnings, as described in section 3.
- **F10.** The report UI shows the Release slices section, the backlog, the client message (with copy), the headline numbers and the warnings. The MVP card becomes "Slice 1" when slices exist.
- **F11.** The Markdown export includes the slices, the backlog, the headline numbers and the client message.
- **F12.** New settings, editable in the Settings page:

  | Setting | Default |
  |---|---|
  | `teamSize` | 3 |
  | `focusedHoursPerWeek` | 30 |
  | `releaseFixedHours` | 6 |
  | `releasePct` | 8 |
  | `slice1MaxShare` | 40% |

  Saved settings that lack these fields load with the defaults.
- **F13.** The estimation prompts and skill exclude per-slice release work.
- **F14.** Tests cover the slice validation and maths (section 9).

### Non-functional

- **N1.** No change to security posture. The new agent is read-only and has the same flags and environment variable stripping as the other agents.
- **N2.** Adds one agent call. Target: the slicing step finishes within the time of a typical reconcile step.
- **N3.** Old reviews render unchanged and can still be resumed (see edge cases).
- **N4.** All slice maths are deterministic and done on the server. The LLM never supplies totals.

## 5. Edge cases

- **Run created before this feature and then resumed.**
  - Its saved `phases` list has no `slicing` entry, and setting the phase would fail on lookup.
  - Resume must add any missing phases in the right order before driving the run.
- **Completed old reviews** never run slicing. The report falls back to tiers, the MVP card and the old MVP warning.
- **Quick mode has no reconcile step.** Slicing reads the single estimator's items.
- **The slicing step fails twice** (the existing retry limit).
  - The run fails like any other step failure and can be resumed.
  - Alternatively, the step is skipped and the report falls back to tiers. See open question Q2.
- **All items in one slice.** Valid, but warn that this is a single launch and slicing gave no benefit.
- **Empty slices** (no items) are dropped and flagged.
- **Shadow slices** still count as effort and calendar. They don't count as "first users" for the time-to-first-users number. That uses the first `live_all` or `live_pilot` slice.
- **No live slice at all.** Time to first users shows "not defined" and a warning appears.
- **The chair adds items without a slice assignment.** They go to Unassigned with a warning. They are never silently dropped.
- **The chair amends the slices and the amendments conflict** (for example, an item moved twice). The last amendment wins, and a warning is shown.
- **Team capacity set to 0 or blank.** Show hours only, never divide by zero.
- **Very small projects** (for example, under 40 h). Release overhead can dominate. The over-thin warning covers this, and the skill tells the Product Owner to use 1–2 slices.
- **A dependency cycle within the same slice.** Not a violation. Cycles across slices show up as violations in one direction.
- **The traditional (no-AI) delivery mode.** Release lines and weeks are computed on traditional hours the same way.
- **The reference factor and AI realisation band** apply to slice roll-ups exactly as they do to totals, so the sum of the slices is consistent with the headline total plus the release lines.

## 6. Failure modes

| Failure | Effect | Handling |
|---|---|---|
| The CLI returns slicing output that doesn't match the schema | No `slicing.json` | Existing retry, then the step fails. The run can be resumed. |
| The output references unknown or duplicate ids, or leaves items out | Wrong totals if trusted | Server validation (section 3.2). Totals always come from final items, never from LLM numbers. |
| The output is huge or truncated | Schema failure | Same as above. The schema keeps slice fields short, with item ids rather than item copies. |
| `settings.json` is missing the new fields | Undefined maths | Settings loading merges the defaults. |
| The report is built while a run is still mid-way | Partial data | Slices only appear once `slicing.json` exists. Synthesis-dependent parts appear once synthesis exists, as today. |
| The red team or chair ignore the slices | The plan is unreviewed | Prompts require it. If `slicing_challenges` is missing, the report notes that the red team didn't review the slices. |

No migrations, external services or background jobs are involved beyond the existing CLI runs. Data is local JSON.

## 6b. Facts verified against the code (2026-12-22)

- **Dependencies only live on the work breakdown.** `reconcileSchema` items have no `depends_on`. Estimator `added_items` and chair `new_items` have none either. The dependency check reads `consolidation.wbs[].depends_on` and treats items without it as having no dependencies.
- **Existing guidance prices launch work as items.** `council-standards` §3 ("deployment and launch, and stabilisation after launch") and the `estimation-method` forgotten-work list ("deployment, cut-over and rollback", "hypercare after launch") both do this. To avoid double counting:
  - **One-time launch work stays as items:** production environment, first cut-over, final hypercare.
  - **The server's per-slice line covers only repeated per-release work:** slice regression pass, deploy and verify, release notes, feedback review and post-release watch.
  - Both skills get this wording.
- **Hard-coded phase lists in the UI.** These must all learn the new phase, or the Product Owner is invisible or unstyled:
  - `web/src/pages/Council.tsx` (`PHASE_LABEL` and `phases`)
  - `web/src/components/RoleIcon.tsx` (`HUES` and the fixed icon `MAP`)
  - `web/src/pages/RunPage.tsx` (`GROUPS` and `outName`)
  - `web/src/components/AgentOutput.tsx` (per-kind renderers)
- **Phase lists are stored per run.** `createRun` copies `PHASES` into `run.phases`, and `setPhase` does `find(...)!`, so an old run resumed on the new code would throw. A normalising step is needed on resume.
- **No local reviews exist** (`data/` is absent), so old-run compatibility is proven with test fixtures (`COUNCIL_DATA_DIR` pointed at a temp directory).
- **The baseline is clean on Node 20.19.5:** typecheck and `vite build` pass, and `node --import tsx --test` works.
  - The build **fails on Node 22.9**: rolldown needs `^20.19 || >=22.12`, so npm skips its native binding.
  - `start.sh` prefers any `v22.*` when the default Node is old, so it can pick a broken 22.x.
  - This is a pre-existing issue, out of scope, and reported separately.
- **Settings page copy is wrong.** It says the auto reference factor uses "a ×1.15 industry prior", but `INDUSTRY_PRIOR` is 1.0. This is pre-existing, out of scope, and reported separately.

## 7. Dependencies

- The `claude` CLI's `--json-schema` structured output, as used today.
- The existing report roll-up (`roll` over a subset) is reused for slice subsets. It may need refactoring so release lines and subsets compose cleanly.
- The existing chair, red-team and editor schemas and prompts change together. Old outputs must still parse.
- No new npm dependencies, except a test runner (see open question Q3).

## 8. Risks

- **The LLM slices badly** (horizontal "backend first" slices, or too many thin ones).
  - Mitigation: the skill's rules, red-team challenges, the chair's ruling and server warnings.
- **Calendar weeks look more precise than they are.**
  - Mitigation: state the capacity model and its assumptions next to the number, show P50 to P80 as a range, and keep client gates as explicit decisions.
- **The cost of slicing scares clients.**
  - Mitigation: show it next to time to first users, which is the trade-off being chosen. The client message frames it that way, as in SureShip.
- **Schema growth in the chair** (an already large output) increases failure risk.
  - Mitigation: keep slice rulings compact (ids plus short reasons). The editors write prose.
- **Double-counting release work** if the estimators ignore the guard.
  - Mitigation: prompt and skill wording, plus a warning if the reconciled overheads include deploy or release-named lines.
- **Old resumed runs breaking** because of the phases list.
  - Mitigation: explicit handling, with a test.

## 9. Success criteria

1. A full review of a sample scope produces `out/slicing.json`, and the report shows at least two slices, each with an outcome, learning goal, release type, P50/P80 and cumulative weeks.
2. **Coverage:** in the final report, every item is in exactly one slice, the backlog or Unassigned. Unit tests cover missing, duplicate and unknown ids.
3. **Dependencies:** a unit test with a dependency on a later slice produces a violation warning. Correct order produces none.
4. **Maths:** unit tests check that:
   - release line = fixed + pct × build hours
   - cumulative P80 for slices 1..k is less than or equal to the sum of the per-slice P80s
   - weeks = hours ÷ capacity, rounded up to half-weeks
   - capacity 0 gives hours only
   - cost of slicing = total with release lines minus total without
5. **Time to first users** uses the first live (not shadow) slice. A unit test covers this.
6. Changing the release settings and reopening a completed report changes the slice numbers, with no re-run.
7. A completed review from before this change opens with no errors and shows the old MVP card. An interrupted old run resumes and passes through the Slicing phase.
8. The red team output includes `slicing_challenges`, and the chair's rulings include slice rulings, on the sample run.
9. The Markdown export contains the Release slices section and the client message.
10. `npm run typecheck` and the new tests pass.

## 10. Assumptions

- **A1.** The defaults are:
  - team size 3 and 30 focused hours per engineer per week
  - 6 h plus 8% release overhead
  - a 40% slice-1 warning threshold

  These are tunable, and will be calibrated later.
- **A2.** One Product Owner call is enough. There is no second product pass during intake, because the intake questions cover the early product framing.
- **A3.** The Product Owner slices the final reconciled items. Red-team and chair additions are assigned by the chair, not by a second slicing pass.
- **A4.** The existing tiers stay on items and keep driving the scope-cut scenarios. The Product Owner may use them as a hint but isn't bound by them.
- **A5.** "Live" means real users in production, possibly limited to a pilot or behind a flag. Demos and staging don't count as live.

## 11. Open questions

- **Q1. Ticket and branch.** Is there a Linear ticket for this? The branch convention needs a ticket id (`feat/iterative-release-slicing-<ticket>`).
- **Q2. When slicing fails after a retry:** should the run fail (consistent with every other step), or carry on and fall back to tiers?
  - Recommendation: fail, so a review is never silently missing slices.
- **Q3. Test runner.** The repo has none. Recommendation: Node's built-in `node:test`, run through `tsx`, so no new dependency is added. Vitest is the alternative if you'd prefer it, since Vite is already in use.
- **Q4. Product Owner model.** Opus is the default. Should it be Fable, like the chair and red team, given that it's a judgement-heavy role? Recommendation: Opus. The red team and chair (both on Fable) review its work anyway.
- **Q5. Client message tone.** Should the draft address the product owner by a name taken from the inputs, or stay generic ("Hi <client>")? Recommendation: generic placeholder, because names in uploaded documents are unreliable.
