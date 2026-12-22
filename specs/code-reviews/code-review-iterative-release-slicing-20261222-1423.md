# Code Review: Product Owner agent and iterative release slicing

_Branch `feat/iterative-release-slicing` vs `main`. Initial review plus one re-review after fixes._

> **Where this file lives:** the review skill's default is `CODE_REVIEW.md` at the repo root. This report follows the implementation doc's convention (`specs/code-reviews/`) instead.

## Verdict: APPROVED

- **Stated intent:** Add a Product Owner agent and iterative release slicing.
  - After the estimates are reconciled, a new step cuts the work into ordered release slices that each go live to real users.
  - The red team challenges the slices and the chair amends them.
  - The server checks coverage and dependency order, adds per-slice release work, and computes per-slice and cumulative P50/P80, calendar weeks and time to first users.
  - The report, export, settings and UI show the result.
  - Older reviews, including interrupted ones that are resumed, keep working.
- **Actual effect:** as stated, confirmed by code, unit tests, fixture tests, an end-to-end pipeline test with a fake CLI, and an HTTP smoke test of the running server.
- **Intent vs effect:** match.
- **Change type:** feature.
- **Blast radius:** the agent pipeline (new step plus changed prompts for estimators, reconcile, red team, chair and the operations editor), report maths (headline totals when slices exist), the stored run format (phase list, `addedPhases`, `estimatedBeforeSlicing`), settings, and the guideline UI.
- **Risk level:** medium. It changes the headline estimate for new reviews. Older reviews were proven unchanged.
- **Files:** 36 in total.
  - **Application:** `server/*`, `web/src/*`
  - **Tests:** 5 test files plus a fake CLI
  - **Knowledge:** council agents and skills
  - **Docs:** README and specs
  - **Migrations:** none
- **Project context:** the repo has no `CLAUDE.md`, `REVIEW.md` or `AGENTS.md`. The global `~/.claude/CLAUDE.md` applies.

**Overall assessment:** The first independent review was **NOT APPROVED**. It found one P1: a repeated slice id from the Product Owner could merge two slices and double-count their hours and release work, all the way into the headline price. It also found one P2 and several P3/P4 issues. All of them were fixed with regression tests. A re-review of the fix commits returned **APPROVED** with two new P3s, and both were fixed too. No findings are open.

---

## Checks Performed

| Pass | Ran? | Candidates | After verification |
|------|------|------------|--------------------|
| Phase 0: Project context | ✅ | N/A | Repo-level files absent; global CLAUDE.md applied |
| Phase 1: Orientation | ✅ | N/A | Stated intent captured |
| Pass 2a: Correctness + Security | ✅ | 4 | 4 (P1-1, P3-3, P3-4, P3-5) |
| Pass 2b: Cascade Detection | ✅ | 4 | 4 (P2-1, P3-6, P4-1, P4-2) |
| Pass 2c: Silent Failure Hunt | ✅ | 0 | 0. LLM output problems become visible issues and warnings, not silent fixes |
| Pass 2d: Git Context | ✅ | 0 | 0. `main` has a single commit, so nothing can be regressed |
| Pass 2e: Intent vs Effect | ✅ | 1 | 1 (P3-2: old runs resumed into slicing) |
| Phase 3: Verification | ✅ | 1 P1 | 1 at confidence 95, reproduced with a script |
| Re-review of fix commits | ✅ | 2 | 2 new P3s (N1, N2), both fixed |

The passes were run by an independent reviewer agent that was given the code and the method, not the author's conclusions. The author ran Phase 0, 1 and 2d.

---

## P1: High / Must Fix

### [P1-1] `server/slices.ts:66-67`: repeated slice ids merged slices and double-counted hours ✅ fixed

- **What:** a missing or repeated slice id fell back to `S${n}`, and that fallback wasn't checked against ids already in use. So `[S2, S2]` (or `[S2, ""]`) produced two slices with the same id, and both claimed every item placed under it.
- **Why it matters:** the duplicated items and their release lines were counted twice in the slice totals and in the headline P50/P80/P90 and cost. The P80 figure is the one used for fixed bids.
- **Confidence:** 95 (Pass 2a).
- **Verified by:** a script with slices `[{id:"S2",item_ids:["A"]},{id:"S2",item_ids:["B"]}]` gave `[["S2",["A","B"]],["S2",["A","B"]]]`.
- **Fix:**
  - The rename now loops until it finds a free id, reports a `duplicate_slice_id` issue, and matches ids case-insensitively (commit `b906d32`).
  - It also skips every id the Product Owner used (re-review N1).
  - Regression tests fail on the old code.

---

## P2: Medium / Should Fix

### [P2-1] `server/pipeline.ts`: no tests for the resume path or the slicing-step wiring ✅ fixed

- **Fix:** `server/pipeline.test.ts` drives the real pipeline with a fake CLI (`server/test-support/fake-claude.mjs`, selected through the existing `COUNCIL_CLAUDE_BIN`). It covers:
  - an old run interrupted at the red team, which resumes through slicing, reuses finished steps, and gives the Product Owner exactly the estimated items
  - a new run that goes through every phase

  Blanking the item list makes the test fail (commit `c206b49`).

---

## P3: Low / Improve

| ID | Issue | Resolution |
|----|-------|------------|
| P3-1 | The headline (with release work) no longer matched "Everything incl. optional" (without it) | Scenarios are labelled "build hours only, before per-slice release work". The slices section explains that the headline covers slices plus backlog plus unplaced items, with release work |
| P3-2 | Old runs resumed into slicing could double-count release work, and a chair that ruled before slicing existed gave no sign of it | Warnings were added. The double-count warning is limited to runs whose estimates were already done (`estimatedBeforeSlicing`, re-review N2) |
| P3-3 | The traditional reference column used release lines sized on AI hours | It now has its own release lines sized on traditional build hours (`totals.traditional.releaseHours`) |
| P3-4 | Chair slice ids were case-sensitive | Ids are now matched case-insensitively |
| P3-5 | The "Release slices" nav link could point at nothing when the approach section was empty | The section now renders on its own |
| N1 (re-review) | A renamed duplicate could take a later slice's id, so a chair move landed in the wrong slice | Renames skip every id the Product Owner gave. Regression test added |
| N2 (re-review) | The legacy warning fired for runs still waiting for answers | It only fires when estimation was finished before slicing existed. Test added |

## P4: Nit

| ID | Issue | Resolution |
|----|-------|------------|
| P4-1 | The editor prompt said slice hours appear "next to this section" | It now points at the Release slices section |
| P4-2 | The plan said the client message lists timings; the skill and prompt say no hours or weeks | Plan corrected |

---

## Evidence beyond the reviewers

- **Old reviews unchanged:** reports for runs without slices are byte-identical to `main` on Full and Quick fixtures. This was checked after every change to `report.ts`.
- **Mutation testing:** breaking the release formula, the dependency check, cumulative P80 roll-up, coverage, first-users selection, slice-id uniqueness or the Product Owner's item list each fails at least one test.
- **HTTP smoke test:** the real server was run on fixture reviews. It returned the report with slices, the Markdown export, and an old run whose phase list shows "Slicing: skipped".
- **Final state:** 42 tests pass, typecheck is clean, and `vite build` succeeds on Node 20.19.5.

## Not covered

- **A live run with the real Claude CLI.** The quality of the Product Owner's slicing and the red team/chair rulings is untested. This is phase 8 and needs the user's go-ahead, because it uses their subscription.
- **Visual check of the UI.** The new pages typecheck and build, and the data they render was checked over HTTP, but they haven't been viewed in a browser.
