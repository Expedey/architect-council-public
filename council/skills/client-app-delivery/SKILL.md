---
name: client-app-delivery
description: Frontend, mobile and QA delivery knowledge. Covers web/mobile stack choices, UI state completeness, accessibility, app store realities and test strategy depth.
---

# Client app delivery & quality

## Frontend / web
- Rendering model (SPA, SSR/SSG like Next.js, or server-rendered) chosen by SEO needs, auth-gated vs public content, and team skills.
- The design system: an existing component library (shadcn/ui, MUI, Chakra) versus custom. Custom design systems cost 2–4x.
- Every screen needs loading, empty, error, partial-data and permission-denied states, plus responsive breakpoints. Count screens × states when sizing.
- Forms: validation, server error mapping, autosave or drafts, file inputs.
- Accessibility to WCAG 2.2 AA: keyboard navigation, focus management, contrast, screen-reader labels. Budget 5–10% of frontend effort, more for complex widgets.
- Performance budget: Core Web Vitals targets, image pipeline, code splitting.
- Browser matrix: the evergreen browsers plus Safari iOS. Ask about IE/legacy Edge and any embedded webviews.

## Mobile
- Native (Swift/Kotlin) versus cross-platform (React Native/Expo, Flutter). Cross-platform is the default for agency CRUD apps. Go native when a heavy device API, peak performance or an existing native team requires it.
- Device features each add effort: camera, push notifications (APNs/FCM setup, permissions UX, deep links), background location, Bluetooth, biometrics, in-app purchase (StoreKit/Play Billing, receipt validation and server notifications), offline storage and sync.
- App store realities: developer accounts (the client should own them), review times, rejection cycles, privacy labels, in-app account deletion, sign-in-with-Apple rule, IAP rules for digital goods (a big commercial issue: the 15–30% fee).
- Minimum OS versions and the device test matrix.
- Release management: versioning, phased rollout, forced-update strategy.

## QA strategy
- Test pyramid: unit tests for domain logic, integration/API tests for every endpoint's auth and validation, a few E2E tests on critical journeys (Playwright/Detox/Maestro).
- What's automated versus manual; regression strategy before each release.
- Test data management and environments.
- Non-functional testing: load, security scan, accessibility audit, cross-browser/device.
- UAT: who does it on the client side, how long, and the defect triage process. UAT is often the longest calendar phase.
- Definition of done per story.

In this agency's workflow, agents write the test suites inside each feature, and Playwright MCP drives end-to-end and visual QA passes. Humans spend their time on exploratory checks of risky flows and on UAT sessions with the client. Don't size testing as a separate 20–35% line.
