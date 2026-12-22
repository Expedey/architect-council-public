---
name: ai-era-delivery
description: How to estimate, challenge and price work for an AI-native agency, where Claude Code generates most of the code and developers pilot and verify it. Covers the right reference class, piloting hours, generative/investigative/operational work, where hours really go, scope tiers, calendar vs effort, and client pricing. Research basis is in ~/architect-council-research/ai-era/ (ai-native.md first).
---

# AI-native delivery: estimating and pricing

## 1. The right reference class
- Population studies (METR's −19%, Google ~10%, DORA, Bain 10–15%) measure **average adopters** using autocomplete and chat in large legacy codebases. They are the **wrong reference class** for this agency. Don't anchor on them.
- **The right reference class** is AI-native teams: Claude Code as an agent, skills, plugins, subagents, automatic review, agent-written tests.
  - METR measured time savings for Claude Code users of 1.5–13×, with a median of ~3.9×.
  - Anthropic reports ~80% of merged code written by Claude.
  - The agency's own worked example: the first phase of a conversation-engine backend took 8–14h of piloting.
  - The reference points in the agentic-build-playbook skill are the prior. The agency's AI-built calibration projects override them when they exist.
- **Brownfield goes slower.** In a client's existing codebase the team doesn't know, agent-built work takes 1.5–3× the reference points. That's correct, not padding.
- Expect **5–10×** on greenfield product work that is mostly generative. Expect **2–3×** on work that is mostly investigative, and **~1×** on operational work. The project's blend sets the total.

## 2. Unit: piloting hours per module
- Hours are **piloting hours**: describing the outcome, steering, reviewing at checkpoints, verifying, and making judgment calls. Agent run time costs tokens and calendar time, not hours.
- Estimate per module. Inside each module, list the subtasks, classify each as generative, investigative or operational, size it from the reference points (agentic-build-playbook §4), then sum.
- Code review, tests, docs and CI happen inside each module through the workflow: `production-code-review`, agent-written tests, Playwright. They are never separate percentages.
- PM, client meetings, UAT sessions and launch go in one "Delivery & client" module. That module is operational: budget roughly 2–4h a week of project duration, plus UAT sessions.

## 3. Where the hours really go (what to size carefully)
These are human-bound, so size them honestly:
- integrations with no API or poor docs (e.g. browser automation of a live third-party UI), and their repair when the vendor changes
- investigative work: real-time and streaming behaviour, race conditions, production-data bugs, tuning LLM prompt quality against an eval set
- compliance and vendor steps: BAAs, approvals, audits. Low effort, long waits.
- client gates: decisions, review rounds, UAT
- PHI and money paths: human review of the risky diffs

Everything else is generative and goes fast. Don't let it borrow the human-bound work's caution.

## 4. Traps (the red team checks these in both directions)
- **Padding (inflation):**
  - sizing a CRUD/admin screen at 8–20h
  - a ticket-per-task breakdown with human minimums
  - review, QA or PM percentages on top
  - "testing takes 30%"
  - building what a managed service or library gives
- **Demo thinking (optimism):**
  - "Claude does it in an hour" for a no-API integration, a novel algorithm or a compliance flow
  - ignoring the 1.5–2× realism factor on first guesses
  - assuming the client answers instantly

## 5. Release slices lead; scope tiers are the lever on size
The delivery plan is an ordered set of **release slices**, each live with real users (iterative-delivery skill). Slice 1 is the first launch and the headline. Tiers remain the tool for "what if we cut scope".
- mvp / full / optional on every module. The MVP is the smallest release that delivers the client's core outcome on its own, typically 30–55% of the hours.
- If the client asks for a smallest first release, that is the MVP.

## 6. Calendar is not effort
- Agents compress effort far more than calendar time. Calendar is set by:
  - human-bound work
  - client gates
  - vendor waits
  - senior review capacity (≈1 reviewer per 3–4 agent-driven work streams)
- Report effort and elapsed time separately. Parallel modules run as parallel agent work streams.

## 7. Pricing and presenting (for the chair's client pricing note)
1. **Lead with the release slices and tiers:** when real users get slice 1, and what each later slice adds. Price fixed per release slice (or module group) at P80. This team's speed is the agency's margin and its competitive edge; hourly billing hands it away.
2. Price **what the client gets**, slice by slice, in our own hours. Don't anchor on what other shops would quote.
3. Name the human-bound modules and why. Price them with a cap or T&M when their unknowns sit outside the agency (third-party systems, vendors, client data). The same goes for anything behind a timeboxed spike, until the spike is done.
4. Make quality visible: automatic AI review on every PR, agent-written test suites, and human review of PHI and money paths.
5. Put the client's commitments in the contract: decision turnaround, review rounds, test accounts and sample data, vendor agreements.
6. Bundle AI tooling into the price.
