# Kinefold release review, 31 December 2026

## Scope

Local release candidate in the clinic copy. The production database, hosted service, original application and Pochette remain unchanged. Testing used synthetic data. No Twilio, Google, hosted email or real patient interactions were needed. No new production migration or environment variable is required by the shared date or SVG controls. See [the clinic guide](CLINIC_GUIDE.md).

## Evidence

| Check | Result |
| --- | --- |
| Root lint, typecheck, production web build and bundle scan | Passed. No configured secret markers found. |
| npm test | 98 passed including permissions, clinical records, concurrent edits, reporting, messaging, links and gesture geometry. |
| npm run test:postgres | Disposable PostgreSQL 18.1. Verified 17 migrations, 37 tables with RLS, no published tables, session mismatch and revocation, cross-practice access controls, concurrency, backup and restore. |
| npm run test:auth and npm run test:local | Simulated auth and local persistence passed. Includes verification, MFA, recovery, revoked sessions, restart and fresh sign-in. |
| Browser regression | 145 passed, 2 phone-only skips on desktop and tablet, and 5 initial failures. After fixing the inventory test's date interaction and reduced-motion handling, all 8 targeted reruns passed across desktop, tablet, mobile Chromium and iPhone WebKit. These are combined runs. |
| Browser clinical controls | 8 passed across four profiles. Touch delivery also tested in mobile Chromium with two real protocol touch points. Includes an axe scan of the picker, focus, Escape, swipe, date wheels, zoom, undo, persistence and print reset. |
| Mobile | 18 automated tests passed. Android QA installed on an isolated emulator. The final QA package cold-launched and passed mobile/scripts/verify-calendar.cjs with both swipes and Today and Tomorrow. Checked sign-in, month and year selection, a circle at 200% zoom, patient plan completion, clinician feedback and link revocation. Expo exported iOS JS and assets. No physical phone tested during this pass. |
| npm run test:records | 200 synthetic patients and 2,000 visits. Roster 38,720 bytes, directory 55,720, visits 516,919 and one chart 12,238. These are local raw JSON sizes. |
| npm run check:videos | 150 of 150 public references available, no unexpected channel changes. Availability does not certify demonstration quality or playback on every network. |
| npm audit | Zero reported advisories in both npm trees after focused updates to three transitive tools. |

Test artifacts are local and ignored under artifacts/clinic-qa-1230, artifacts/mobile-qa and output/playwright. Keep them private. Avoid recording production screens.

## Operator gates before any real patient use

1. Review and commit the intended files in the clinic project only. The working tree already contained changes, including mobile sources. Review the entire proposed diff. Pushing main may start a Render deploy.
2. Replace any secrets previously exposed in chat. Review database role, certificate verification, origin allowlists, Supabase mail, recovery, session revocation and MFA with test staff. Never put database or server credentials in a phone or browser bundle.
3. Follow [database setup](DATABASE.md) and [import instructions](IMPORT.md). Confirm operator-approved encrypted backups, retention and restore tests in the target hosting environment. The local restore proves the test fixture only.
4. Verify the practice time zone, national phone entry, opening hours, clinic consent, staff assignments, USD collection policy, expense rules, rent and receipt format. Complete a two-person rehearsal of booking, conflicting updates, visit completion, link withdrawal, stock and end-of-day reconciliation.
5. With clinic approval, verify [Google](CALENDAR.md) and [WhatsApp](MESSAGES.md) against authorized test accounts. Confirm the exact sender, a reminder, delivery callback, opt-out, stale request rejection and takeover. Ensure continuous worker availability for automatic reminders. Keep unavailable integrations disabled.
6. Require clinician sign-off on the diagrams, side labels, intake, outcome interpretation and every exercise or linked demonstration to be used. Provide the publishing operator's privacy contact, retention and deletion policy. Have qualified local reviewers assess sensitive-data handling, hosting location and vendor terms before intake. This review does not establish legal compliance.
7. Check the release-signed ARM64 build on a real Android phone. For iOS use a Mac and authorized signing. On both check swipe, zoom, drawing, screen protection, sleep and unlock, interruption during editing, loss of network, recovery, PDF sharing, return from Google and patient link handling. A simulator, JS export or QA build is insufficient for this gate.
8. Stage a rollback and health check. Verify /api/ready with the intended runtime role and review operational alerts without logging notes, phone numbers, links, secrets or request bodies.
