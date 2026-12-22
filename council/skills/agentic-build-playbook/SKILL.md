---
name: agentic-build-playbook
description: How this agency actually builds software, for every council role. Claude Code is the builder, and developers plan, steer and verify. Covers the plan → implementation doc → subagent phases → automatic review workflow, the skills and connected tools (MCP servers) it relies on, what agents do well and badly, how to design systems that agents build fast, and the piloting-time reference points used for estimates. Distilled from the agency's own delivery methodology.
---

# Agentic build playbook (how this agency builds)

The agency uses Claude Code as an **agent, not an advisor**. The developer describes the outcome, and Claude Code writes the code, runs it, reads the output, fixes the errors and comes back with a working result. The developer is the **pilot and guarantor**: they set goals, review at checkpoints, catch risks and make the judgment calls. "You vouch for the code, not Claude Code." Developers rarely type production code.

## 1. The delivery workflow (every non-trivial change)
1. **catchup:** read the project's context files (vision, architecture, journal, decisions, backlog) and the git and ticket state.
2. **create-plan:** a requirement-side plan covering objective, user and technical flow, edge cases, failure modes and open questions. Explorer subagents handle discovery.
3. **create-implementation-doc:** phases, the files each phase owns, and the checks that must pass.
4. **do:** each phase runs in an isolated worker subagent; several run in parallel when phases are independent. The main session orchestrates.
5. **Checks after every phase:** tests run by the agent (`pytest`, `vitest`, `pnpm build`, `tsc`), migration upgrade and downgrade, Playwright screenshots and end-to-end runs.
6. **production-code-review skill** on every PR: severity-ranked findings with P0–P4 tiers, fixed by the agent, then re-reviewed.
7. **create-commit / create-pr-description:** structured commits and PRs; context files updated at the end of each session.

Hooks run lint, syntax checks and branch protection automatically. Swarm orchestration (6–8 agents) handles parallelisable work such as scaffolding many modules at once.

## 2. Tools that close the agent's gaps (connected to Claude Code)
- **Playwright MCP:** the agent sees and drives the rendered UI, takes screenshots and runs end-to-end and QA passes. Mandatory for frontend work.
- **Postgres MCP:** schema inspection, checking migrations, data checks.
- **AWS API, CloudWatch and IaC MCPs:** provisioning through the CLI or scripts, reading logs, validating templates.
- **Context7:** current library and framework docs. **GitHub and Linear MCPs:** PRs, diffs and tickets.
- **Plugins and skills:** frontend-design (UI from a component library), production-code-review, the planning and implementation skills above, and the agency's own skills per project.

## 3. Where agents are fast, and where they aren't
| Kind of work | How much agents help | Examples |
|---|---|---|
| **Generative** (new code, config, templates, tests) | **a lot**: a full feature in 0.5–1.5h of piloting | endpoints and services, models and migrations, pages, components, CRUD/admin, CI config, test suites, typed API clients, IaC from CLI or templates, notification templates, standard LLM calls |
| **Investigative** (debugging, diagnosing, unfamiliar or undocumented systems) | **some**: humans lead, agents assist | bugs that need investigating, streaming and real-time quirks, race conditions, bugs that depend on production data, reverse-engineering a third-party UI, tuning performance and prompt quality |
| **Operational** (console actions, approvals, waiting, human sessions) | **little**: people time | vendor agreements such as BAAs, app or SMS approvals, DNS, client meetings, UAT sessions, founder review rounds |

Never apply one multiplier to a whole module. Break it into subtasks, classify each one, estimate, then sum. Agents struggle with:
- visual bugs, unless Playwright MCP is connected
- timing-dependent bugs
- bugs that depend on production data
- console-only operations
- secrets not present in the shell
- approving destructive infrastructure changes, which always needs a human

## 4. Piloting-time reference points (human hours, agent-level work)
_As of December 2026, with Claude Opus/Fable-class models. They assume greenfield code (or code the team knows), a clear spec and normal risk. Review them every six months or when a new model lands; older ranges are probably too long._
| Subtask | Piloting time |
|---|---|
| API endpoint (route, service, model and test, run until green) | 15–45 min |
| Model change and migration, reviewed, both directions tested | 5–20 min |
| Page or screen (server and client parts, API wiring, types) | 15–30 min |
| UI component on the component library, checked with Playwright | 15–30 min |
| **Full feature (backend, frontend, migration and tests)** | **30 min–1.5h** |
| CRUD set for one entity (model, endpoints, admin list and form, tests) | 30–45 min |
| Config, env or dependency change across the repo | 5–15 min |
| Bug fix with a known cause | 15–45 min |
| Bug diagnosis with an unclear cause | 1–3h |
| Refactor | 15 min–1h |
| Architecture or design analysis and plan (no code) | 1–3h |
| CI/CD pipeline change | 15–30 min |
| Infrastructure provisioning by script or CLI | 1–2h per resource group |
| Infrastructure debugging (connectivity, permissions) | 0.5–2h |
| Data migration script (write, run, validate) | 1–2h plus transfer time |
| Third-party API integration with good docs and a sandbox | 1–3h |
| Integration with poor docs, or browser automation of a live UI | 4–12h, plus maintenance |
| LLM feature: prompt, structured output and a small eval set | 2–6h, plus tuning rounds |

**Adjust the reference points before using them:**
- **High-risk subtasks** take ×2 (range 1.5–3): money, auth, PHI, data deletion or export, live migrations, tenant isolation. The extra time is review and verification.
- **An unfamiliar existing codebase** takes ×1.5–2; large legacy code takes ×2–3, plus a "map the code" subtask.
- **No generative subtask is over ~3h.** If it can't be split that small, it's investigative.

**Realism factor:** the agency's own measurement found real piloting time ran ~1.5–2× Claude's own first guess, once every use case was covered. Reference points are optimistic first guesses: add +50% for unknowns on generative work and more on investigative work. Report effort and elapsed time separately: an approval can be 15 minutes of effort and a 48-hour wait.

## 5. Designing for agent-built delivery (for architects and leads)
Choose what agents build fastest and verify best:
- boring, well-documented, popular stacks
- a monorepo with typed contracts end to end (OpenAPI → generated client, shared types)
- managed services over self-hosting, and buying over building
- test-first loops the agent can run headless
- IaC driven from the CLI
- one adapter boundary around anything agents can't test locally (third-party UIs, vendors)

Put human checkpoints where judgment matters: PHI and money paths, auth, destructive migrations, prompts that carry domain methodology.

## 6. The goal is throughput
When a task compresses 5×, the team ships 5× more in the same time. It doesn't stop early. Estimates must reflect how the team really works, or the agency loses deals to teams that do.
