---
name: iterative-delivery
description: How to cut a project into ordered release slices that each go live to real users and teach the team something, instead of one MVP and a single big launch. Covers iterative vs incremental delivery, what counts as live, the walking skeleton, what must ship in slice 1, contracts that are expensive to change, "visible then trusted" slices, splitting patterns, learning goals, slice size against release overhead, backlog discipline and how to explain the plan to a product owner.
---

# Iterative delivery: release slices

A client's product owner doesn't want "the whole thing in eight weeks". They want **something real in front of users soon, then a steady rhythm of improvements they can steer.** Every week without real users is a week of building on guesses. Your job is to turn the panel's work breakdown into that rhythm.

## 1. Iterative, not just incremental
Picture the classic two rows of the Mona Lisa:
- **Incremental:** paint one finished corner at a time. Nothing is usable until the last piece lands.
- **Iterative:** a rough sketch of the *whole* picture first, then each pass makes it better.

Aim for iterative. Slice 1 is a thin but complete version of the core journey, not one polished module. Later slices deepen it.

## 2. What "live" means
A slice is live when **real users use it in production**:
- **live_all:** every intended user.
- **live_pilot:** a named pilot customer or user group, often behind a feature flag. This still counts as live.
- **shadow:** it runs in production but its results aren't trusted or shown as final yet. For example, the system records results but they don't count in a score, or a new judge adds a note but doesn't change the outcome. Shadow slices produce learning and data safely. They do **not** count as "first users".

A demo, a staging environment or an internal walkthrough is not live.

## 3. Rules for a good slice plan
1. **Vertical, never horizontal.** Each slice cuts through UI, API, data and operations so a user can complete something. "Backend first, then frontend" is not a slice plan.
2. **Slice 1 is a walking skeleton.** It holds the smallest end-to-end version of the core journey, at production quality: real auth, real data, deployed, monitored. Aim for slice 1 to be **15–35% of total hours**. Over 40% is a warning sign.
3. **Launch-gating safety work goes in the slice that first exposes the risk, usually slice 1.** Auth, permissions, secret handling, data protection, legal and compliance gates, and payment correctness are never deferred to a later "hardening" slice. If slice 1 exposes data, slice 1 includes its protection.
4. **Contracts that are expensive to change go early and complete.** These include public API shapes, data formats sent to customers or other systems, database schema for core entities, and anything a customer will build against. Ship the full shape in the first slice that uses it, even if some fields stay unused for now. Changing it later breaks what customers have built.
5. **"Visible, then trusted."** When a new result could mislead users if it's wrong (a pass rate, a score, a billing number), split it. First make it visible but not counted (shadow), then let it count once it's proven complete and correct.
6. **Every slice has a learning goal and a success signal.** Ask: "What will we know after this is live that we don't know now?" The success signal is observable, for example "5 pilot users complete a booking without help in week 1" or "at least 80% of runs report back complete". If a slice teaches nothing, merge it into a neighbour.
7. **Respect dependencies.** An item can't ship before the items it depends on (`depends_on` in out/consolidation.json). Move the dependency earlier or the item later.
8. **Mark what can move.** After the first two or three slices, the order should follow user feedback. Set `reorderable: true` on slices whose position isn't forced by dependencies, contracts or safety. That tells the client which choices are still theirs.
9. **Name the client's decisions.** List what the client must decide or provide before each slice can start (content, credentials, a pilot customer, sign-off), with a needed-by.

## 4. Splitting patterns (when a slice is too big)
- **By workflow step:** the core happy path first; secondary steps later.
- **By user type:** one role end to end first (for example, customers before admins); others later.
- **By data or platform variation:** one data source, region, file format or platform first.
- **By rule complexity:** simple rules first, edge-case rules later. Keep manual fallbacks for the rest meanwhile.
- **By depth of trust:** shadow first, trusted later (rule 5).
- **Manual first:** an ops person does a step by hand behind the scenes until volume justifies automating it. This only works when the manual step is safe and cheap.

## 5. Slice size vs release overhead
Every slice costs release work: a regression pass, deploying and verifying, release notes, a feedback review and watching it after release. **The server adds this per slice automatically** (context/house.md states the numbers). That means:
- Don't cut slices so thin that the release work rivals the build work. As a guide, a slice should hold at least about 3× the fixed release hours of build work.
- Usually 3–8 slices. A small project (under ~150 hours) usually needs only 2–3. More than 12 is a warning sign.
- Slicing costs some total effort. In return, real users arrive weeks earlier and the team stops building the wrong things. Say this plainly. It's the trade the product owner is choosing.

## 6. Backlog discipline
Not every item needs a slice. Put an item in the backlog, with a reason, when:
- it's optional or gold-plating (often `tier: optional` in the work breakdown)
- it should wait for evidence from earlier slices ("build only if pilot users ask for it")

Every item must end up in exactly one slice or in the backlog. Never leave one out, and never put one in two places.

## 7. What you don't do
- **Don't estimate hours.** The server computes slice hours, release overhead and calendar weeks from the reconciled estimates and team capacity. Don't put hour or week figures in your fields. Refer to sizes in words ("the largest slice").
- **Don't redesign the solution.** If the architecture makes slicing impossible (for example, a big-bang data migration), say so in slicing_notes_md as a finding for the chair.
- **Don't invent requirements.** Slice what the panel scoped.

## 8. The client message
Write it for a busy product owner who will decide in two minutes:
- Open with agreement on the approach in one line.
- List the slices in order, one line each: what users can do after it ships.
- Say which slices can move based on feedback.
- Name the decisions you need from them.
- Close by asking whether the order works for them.

Use "Hi <client>" as the greeting placeholder. Leave out hours, weeks and internal item IDs; the report shows the numbers next to the message.

## 9. Worked example (shape only)
A test platform wants customers to run its tests with their own AI agents:
1. **Run our tests with your own agent** (live_pilot). It uses what already exists, plus a short guide. Learning goal: do customers pull tests at all, and which ones? The secret-masking fix ships here, because this slice already exposes failure reasons.
2. **Run IDs and results sent back** (shadow). Results show up in the platform tagged "Customer" but don't count yet. The full result format ships now, because customers will build against it.
3. **Results count in the pass rate** (live_all), once completeness checks exist.
4. **Screenshots and logs on each result** (live_all, reorderable).
5. **Run from CI** (live_all, reorderable).
6. **The platform's own judge adds a note** (shadow), so the team can measure how often it's right.
7. **Verified results** (live_all), once slice 6 has proven the judge.
