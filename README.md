# Architect Council

A local web app that runs a **panel of senior engineering roles** on your own **Claude Code subscription**. You drop in a scope document or idea. You get back a technical guideline, an hourly estimate (P50/P80/P90) and a blocker register.

No API keys are used. The server spawns your installed, signed-in `claude` CLI in headless mode for each agent.

## Run it

```bash
./start.sh          # builds if needed, serves http://localhost:4317 and opens it
./start.sh dev      # hot-reload dev mode (UI on :5173, API on :4317)
```

- **Node:** needs Node 20.19+ or 22.12+. The Vite 8 build uses a native binding that npm skips on Node 22.0–22.11, so `vite build` fails there. `start.sh` picks an nvm Node 22 if your default Node is older; make sure that one is 22.12 or newer.
- **Tests:** `npm test` runs the server tests (slice validation and maths, report fixtures, settings, phase migration) with Node's built-in runner.
- **Sign-in:** if you're not signed in to Claude Code, the app opens a sign-in panel. It has an embedded terminal running the real `claude auth login`.

## How a review runs

| Phase | Agents | Default model |
|---|---|---|
| Intake | Requirements Analyst. Ambiguity scan; asks ≤8 questions, each with a default | Opus |
| Clarify | **You** answer, or accept the defaults | — |
| Specialists (parallel) | Principal Architect, **Pragmatic Architect** (contrarian), Database, Security & Compliance, SRE & Platform, Backend, QA. Frontend/Mobile, Integrations and AI/ML join when needed | Opus (QA: Sonnet) |
| Work breakdown | Delivery Lead merges everything into one deduplicated breakdown, adds forgotten work and lists conflicts | Opus |
| Delphi estimate | 3 independent estimators, each using a different method: bottom-up, analogy/reference class, top-down ratios | Opus, Opus, Sonnet |
| Reconcile | Delivery Lead settles the divergent items on the evidence | Opus |
| Slicing | **Product Owner** cuts the work into ordered release slices that each go live to real users, with a learning goal per slice. The server checks coverage and dependency order and computes the hours and weeks | Opus |
| Red team | Pre-mortem, assumption audit, empty-world test, optimism detection, blockers and showstoppers, and challenges to the slice plan | **Fable** |
| Synthesis | Tech-Lead Chair rules on conflicts and red-team challenges (up *and* down), rules on the slices, gives a readiness verdict and keeps a minority report. 3 Guideline Editors then write the sections in parallel | **Fable** + Opus |

**Quick read** mode runs a smaller panel: 4 specialists (including the contrarian) and 1 estimator, all on Opus.

Synthesis is split so it stays fast and robust. The chair writes compact rulings, then 3 Guideline Editors write the long sections in parallel, following those rulings.

The server does the estimate maths, not the LLM:
- **Per item:** PERT expected value, with best/worst read as P10/P90 (σ = (P90 − P10) / 2.56).
- **Overall:** a configurable correlation between items, explicit overhead lines, and a reference-class factor. That factor is your own median overrun once you have 3 or more calibration projects. Until then it's ×1.0, and the report is flagged as uncalibrated.

## Release slices

Product owners don't want the whole thing after eight weeks. They want real users on something soon, then improvements they can steer. So every review plans delivery as **ordered release slices**, each live with real users (everyone, a pilot group, or "shadow": running but not trusted yet), instead of one MVP and a single big launch.

- **The Product Owner proposes the slices.** It works from the `iterative-delivery` skill: slice 1 is a thin end-to-end version of the core journey, safety and hard-to-change contracts ship early, and every slice has a learning goal and a success signal. It also writes a short message for the client's product owner.
- **The red team challenges them, and the chair rules.** The chair moves items between slices or to the backlog, and must place every item it adds.
- **The server checks and prices them:**
  - Every estimated item is in exactly one slice, the backlog or a visible "not placed" list.
  - Items can't ship before what they depend on.
  - Each slice gets P50/P80 hours plus its own **release work** (default 6 h + 8% of the slice's build hours: regression pass, deploy and verify, release notes, feedback review). Estimators price only one-time launch work, so nothing is counted twice.
  - Hours become **calendar weeks** from the team capacity in Settings.
  - The report leads with **time to first users**, the time for all slices, and the **cost of slicing** in release hours.
  - With slices, the headline estimate includes the release work.
- MVP / full / optional tiers stay as **scope-cut options**.

Reviews created before this feature open as before, with the MVP view.

## Where things live

- `council/`: the panel, laid out as a valid Claude Code plugin.
  - `agents/*.md`: roles, with model and effort in the frontmatter.
  - `skills/*/SKILL.md`: the knowledge packs (checklists and methods). Edit these to tune the council.
- `server/`: Express + WebSocket. `claude.ts` wraps the CLI, `pipeline.ts` orchestrates, `report.ts` does the maths, `slices.ts` checks and prices the release slices. Tests sit next to the code (`*.test.ts`).
- `web/`: React UI.
- `data/`: reviews, settings and calibration. It stays on this machine.

## Safety

- **Network:** the server binds to 127.0.0.1 and rejects foreign `Host` and `Origin` headers, which blocks DNS rebinding and other websites.
- **Agent permissions:** agents run with read-only tools (Read/Glob/Grep/WebSearch/WebFetch). Bash, Write and Edit are disallowed, and `--safe-mode` ignores your personal hooks and plugins.
- **Billing:** `ANTHROPIC_API_KEY`/`ANTHROPIC_AUTH_TOKEN` are stripped from every child process, so usage always comes from your subscription login.
- **Credentials:** the app never reads or stores your credentials. It only calls `claude auth status`.
- **Intended use:** personal use only. Anthropic's terms don't allow offering claude.ai login inside an app for other people.

## AI-native estimating

The agency builds with Claude Code as the main code generator; developers plan, steer and verify. Estimates are in **piloting hours**: the paid human attention, not agent run time. The method comes from the agency's own delivery methodology, and is encoded in `council/skills/agentic-build-playbook` and `council/skills/estimation-method`.

### How the numbers are produced
1. **Specialists design; they don't estimate.** The delivery lead builds a **module plan**, using the client's own module list when the scope has one, plus a "Delivery & client" module for PM, meetings and UAT.
2. **Three independent estimators** size every module the same way:
   - **Break** it into subtasks. No generative subtask may exceed ~3h.
   - **Classify** each subtask:
     - *generative*: agents build it
     - *investigative*: debugging, live third-party systems, tuning
     - *operational*: people, approvals
   - **Risk-tag** each subtask. High-risk work (money, auth, PHI, migrations) counts ×2.
   - **Size** each from the reference points. A full feature is 0.5–1.5h of piloting.
   - **Add** a realism factor and a range width set by the number of open decisions.
   - **Spike** very unclear work: a timeboxed spike instead of a guess.
   - **Name** waits, but never count them as hours.
3. **Challenge and ruling:** the delivery lead reconciles the estimates. The red team attacks padding and optimism alike. The chair rules, and checks that agent-built work stays small and every large module is large for a reason it can name.
4. **Release slices:** the product owner cuts the modules into release slices. The server adds per-slice release work, and the headline prices exactly the modules in the slices. Options and backlog are shown separately.
5. **What the report shows:**
   - P50/P80/P90
   - where the hours go: agent-built, hands-on, people time
   - subtasks and risk tags per module
   - release slices with calendar weeks
   - sanity warnings
   - the chair's client pricing note

### Tuning
- **Settings:**
  - your workflow description, which every agent reads
  - release-work defaults
  - team capacity
- **The Council page:** each role's prompt, model, effort and knowledge packs (the ⚙ Settings button on its card).
- **Calibration:** tick "AI-built" on finished projects. With 3 or more, their actual ÷ estimate ratio replaces the prior.

Runs made before December 22, 2026 used an earlier estimating model; they still open, showing their hours only.

### Sources
- The agency's own delivery methodology (internal).
- Estimation ideas adapted from these open-source projects:
  - [mythical-agent-month](https://github.com/MedAdemBHA/mythical-agent-month) (MIT)
  - [real-eta](https://github.com/ttebify/real-eta) (MIT)
  - [progressive-estimation](https://github.com/Enreign/progressive-estimation) (MIT)
  - [agent-estimate](https://github.com/kiloloop/agent-estimate) (Apache-2.0)
  - [stream-coding](https://github.com/frmoretto/stream-coding) (CC BY 4.0)
