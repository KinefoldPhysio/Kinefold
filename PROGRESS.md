# Progress

## 2026-12-26 • Foundation

- Active brief copied from C:\CS\PhysioManager\PHYSIO_REQUIREMENTS.md. New project C:\CS\physio-manager-clinic. No original repo writes. No remote attached. Read IMPLEMENTATION_PLAN.md before resuming.
- Audited original, commercial and automation projects. Original source copy saved in local git 1f7f8d1 with npm lock. No local secrets or patient data carried across. scripts/sources.py recorded 944 original source tree fingerprints in ignored artifacts/source-hashes.json. Re-run without --capture to compare.
- Original copy validation before changes: npm ci, all 47 Node tests pass, Vite production build successful. Logs in artifacts/initial-*.log. Node 24.14, PostgreSQL 18 tools, npm 11 and Python available.
- External release dependencies will include a new dedicated database and Supabase Auth, a deployed HTTPS origin, approved Google client, messaging credentials/templates/consent, optional Gemini configuration and mobile signing. No production connections or messages authorized.
- In progress: milestone 1 database and app setup. Later milestones not yet complete.

## M1 • Identity, practice, invitations and device shell

- Added private schema pm, mandatory per-transaction pm_runtime role, pg verified identity boundary, PostgreSQL security policies and explicit service role pm_worker. The production identity provider checks Supabase Auth on each request. Membership by verified email, multiple admins, founder/self guard, secretary/senior/junior capabilities, independent private practice with separate terms, opening hours, optional partnership note, activity history and immediate suspension on the next request.
- Local-only sandbox uses PGlite, scrypt and short-lived in-memory sessions, loopback, no email verification and no external services. Never use real data in this mode. Login, registration, settings, team, dark theme, compact tablet navigation and mobile dock implemented. Remote mail delivery is separate. Invitees sign in using the exact invited address.
- Baseline API/adapter fixtures live in tests/legacy for comparison. Production uses server/app.js with direct SQL. Browser regression fixtures from the old product are being replaced with real local HTTP + PostgreSQL flows in tests/flows because the old tests intercepted the entire API and assumed single-user routing.
- node --test tests/clinic/identity.test.js passed through Express with two tenants and direct SQL denial checks. Browser identity.spec passed desktop, phone, tablet and iPhone-sized WebKit. Screenshots reviewed in output/playwright. Fixed cramped mobile time controls, refined brand spacing, removed lint warnings. Build and scoped TS checks passed. No physical mobile or hosted service tests.
- Found the doctor's original format-only assessment exports on this machine, validated against the original strict definition-only schema. Two identical content exports have 79 questions across seven tabs. An earlier set contains ten. Private copies in ignored private/ for deliberate import into one authorized practice, never distributed in client code.
- Next M2 clinical directory, assignment and publishing. Continue reading PHYSIO_REQUIREMENTS.md. All work stays inside C:\CS\physio-manager-clinic.

## M2 • Directory and questionnaires, in progress

- Built separate patient directory and confidential charts with assignment and additional clinician access, optimistic saves, immutable chart history, clinical query filters, versioned drafts, publishing, per-patient supplements and original format import. Existing original intake summary is review-gated. Doctor-specific export available to the sandbox or one explicitly configured destination practice.
- Direct SQL + API isolation and assessment tests passed. Browser clinical.spec passed desktop and phone with individual questions and previous versions. Second visual pass improved mobile long questions, assignment changes and summary visibility. Running full questionnaire checks, then source migration verification before proceeding.

## M2 • Preserved clinical data and intake complete

- All 8 assessment browser tests passed in desktop, tablet, mobile and iPhone-sized WebKit, including all 79 questions across seven tabs with 14 required responses. Reviewed screenshots, wrapped long questions, separated reorder controls, improved consent controls and guard against a chart overwrite on reassignment. No external AI calls.
- Added pm.visits, pm.charges and pm.appointment_links to support archival transfer and subsequent scheduling and clinical flows. A new read-only importer compares both directions in PostgreSQL. Requires one verified destination founder, no existing staff, invitations or records and the expected source schema and doctor. Failure or default dry run rolls back all writes. Credentials never transferred. See docs/IMPORT.md.
- API/SQL tests passed for identity, patient forms and a synthetic original schema mapped to the new practice. Tested failure on unexpected column, incorrect owner/email and repeat import. Production build and typecheck passed. Resolved two lint-only React export warnings. Subsequent edits will be rechecked at final regression. No production data accessed or moved.
- M3 next. Continue within the new project only.

## M3a • Scheduling and personalized day, in progress

- Calendar SQL and API implement UTC appointments, local-time recurrence with atomic conflict rollback, treatment rooms, private rental access, blocked time, attendance status and clinician hours. Scheduling tests passed for overlap, recurring visits, DST, separation of renters and multiple clinics. A partial-update default reset confirmed appointments. Fixed and covered room and status updates.
- My Day, patient previews, visits, room settings, day/week/month views, practitioner filtering and drag confirmation in browser QA. Fixed missing roster reference and enabled no-undef lint. React compiler generated an unconditional null read of the pending drag value in a production build. Disabled the optional Babel compiler and guarded the handler. Verify flows and compare builds. Next Google calendar connections and conflict-safe sync.

## M3a • Calendar core passed

- Browser registration → room → patient → weekly booking → reschedule → conflict warning → change of view passed on desktop, mobile, tablet and iPhone-sized WebKit. Desktop test drags an event, confirms, verifies its time and prior confirmation status. Visual review corrected week label, centered selected day, adjusted mobile viewport and kept notifications above the time grid. Sandbox build 13.47 s with compiler, 2.40 s without on this machine. No device hardware tests yet.
- M3b Google integration in progress. Dedicated encrypted server credentials, PKCE with browser binding, per-user calendar visibility, explicit scope elevation and write intent. Use provider fakes for tests and document actual connection requirements.

## M3b • Multiple Google connections and sync verified locally

- Per-clinician PKCE + browser-bound state, authenticated encryption, read-only by default. Multi-account calendar listing and visibility honors access roles. Original conservative matching algorithm and manual links retained. Explicit Google import maps to one appointment, prevents duplicate display and duplicate creation, and keeps private Google titles out of reception.
- Linked appointments have bidirectional time sync with a durable Postgres queue, version checks, leases, conflict review, retries and visible status. New private Google events have a generic title. Existing Google events with guests or recurrence remain read-only to this app. Operators need to enable Google Calendar API and configure OAuth. See docs/CALENDAR.md. Unlinked private Google events are overlays, not clinic reservations.
- Provider double + real Express and PostgreSQL tests passed for PKCE replay, read/write and clinical access isolation, shared permissions, identity, masking, duplicates, conflict resolution and retry. Mobile and desktop simulated OAuth, visibility and sync browser flows passed. Reviewed phone screenshots. Lint, typecheck and production build pass. No live API or account used.
- M4 next, followed by exercises, communications, operations, analytics and final validation. Tool helpers were recorded locally in ignored artifacts/toolkit.json for continuity.

## M4 • Visit authoring and recovery in review

- Added single-appointment documentation, partial drafts, versioned amendments, attendance and separately versioned payments. Editors support reviewed Quick Fill, background and history, mark/circle/draw on four views, multi-select 3D atlas and manual outcome measurements. Visit history includes treatment response, goals, comparison and follow-up. Commercial library retained for anatomy and upcoming prescription work.
- Visit SQL and API tests and three focused unit tests pass. First browser run caught a date-only parser issue in the in-memory database. Fixed constructor and covered exact date. Kept the review checkbox visible while checked, reduced previous-note density for mobile. Browser tests with 3D underway.

## M4 • Clinical workflow verified

- Eight visit and atlas browser flows passed across desktop, mobile, tablet and iPhone-sized WebKit. Both an atlas deltoid and knee were selected in one view and saved. Compared two visits with different pain and rotation values. Visual review covered editor, Quick Fill, 2D drawing, 3D, history and comparison. Adjusted narrow date selector, removed active underline and reduced balance height for the next regression. Lint, typecheck and production build passed.
- M5 next. Scope decisions recorded in IMPLEMENTATION_PLAN.md. All work is still on synthetic data in the separate project.

## M5 • Patient exercise programs

- Structured exercise editor integrated with visit notes, two-way entry through anatomical selections and search, editable clinic templates, ordering, doses, notes, optional YouTube links without embeds, native share, clipboard and manual WhatsApp handoff. The separate patient route requests only program data. No staff login required. No external network contact in exercise browser tests.
- Applied and verified 008_exercises.sql locally. SHA-256 digest only, consent gating, expiry, revocation, version checks, isolated daily self-reports, closure on reassignment and suspension. Non-prescribers cannot change an existing prescription even by clearing it, but can update their own clinical notes. Exercised with multiple accounts and direct SQL.
- All four patient handout tests passed on desktop, 375px phone, tablet and iPhone-sized WebKit. Atlas → filtered exercise list → prescription → signed visit also passed desktop and mobile. Reused the licensed reference figure and tests for 634 indexed structures. 150 original movement illustrations, 11 body regions. node scripts/check-exercises.js rendered 1,200 SVG poses, checked motion and invalid coordinates. Sheets are local in artifacts/exercise-checks for visual and practitioner review. These engineering tests do not certify clinical appropriateness. Lint, scoped typecheck and production web build successful. External messaging, media provider availability and real device checks pending.
- M6 next. Reviewed CustomerAutomation command, reminder, slot, guardrail and delivery logic. Integrate per-practice WhatsApp without exposing appointment or patient details to a generative service.

## M6 • Communications and approval

- Added migration 009 and server routes for role-scoped inbox, private patient text, status history, durable outbound claims and approval decisions. My Day, Calendar and profiles open the matching thread. Clinical and desk users can log phone requests and review alternatives without provider setup. Office questions route through a local weighted phrase model. Exact words alone can confirm a unique visit. Other changes always await staff action.
- Signature tests with the official Twilio SDK and synthetic envelopes, fake outbound client plus local PostgreSQL passed. Verified consent, privacy, STOP, duplicate callbacks, role checks, switched times, takeover, failure handling, ambiguous delivery, a competing booking and a failed approval rolling back. Fixed stale reminder context after a decision. Varied offered slots using the source window logic and a nearest-time candidate.
- Four phone-request browser flows passed across Chromium desktop/mobile/tablet and iPhone-sized WebKit. Fixed thin WebKit text by replacing the variable font package with four static Outfit weights. Hid the dock during review, checked the new screenshot and passed both phone flows again. Full regression follows in M9. Provider activation remains external. See docs/MESSAGES.md.
- M7 payments, operations, inventory and agreements next.

## M7a • Payment register

- Added charge-to-appointment binding and minimal desk billing projection. Original amounts, USD cents and status flags retained. Versioned receipts, dated installments, partial balances, receipt corrections and prior versions. A documented appointment inherits its existing front desk payment. Patient balances and visit payment actions link to the register.
- Confirmed multi-user permissions, cross-clinic isolation, price history, stale updates, desk-to-note attachment and overpayment protection in PostgreSQL. Legacy import and visit tests passed. Desktop and mobile browser flows for collecting part, completing note, paying remainder, review and printing passed. Receipt PDF output undergoing visual validation. Costs, recurring expenses, budgets, stock, service reminders and independent rent next.

## M7a–b • Receipts, costs and stock confirmed

- Checked single-page PDF visually and with text extraction. Added printable margins and heading rule. No surrounding workspace or other patient text. Desktop, mobile and tablet flows passed. iPhone-sized WebKit timed out waiting for a visible control during a parallel run, then passed separately. Repeat under final browser regression.
- 011_operations.sql adds private stock counts, journal, payment-linked costs, calendar-based reminders and monthly budgets. Atomic stock changes use a version and database lock. Purchases and equipment service can write a linked cost in the same transaction. Confirming a recurring reminder creates one paid bill, with skip, edit and stop available. My Day links low stock, servicing, expiry and recurring items. Owner-only screen access plus DB protections.
- Three API/unit checks passed (concurrent stock changes, duplicate costs, due calculations, unknown and forbidden actions, isolation). Simulated purchase → use → service from My Day → budget → recurring reminder → payment → void passed all four browser profiles after visual review. Corrected narrow filters and blank fields. No lint or typecheck issues. Next independent rent confirmation, then reports and release verification.

## M7c • Independent rent confirmed

- Administrator-only agreement payment review. Quote calculated privately from a fixed amount or the practitioner’s dated receipts. Shared rent, period, date and method only. Warned about inference from a percentage. Patient, appointment, treatment and payment line items remain private. Transactions are manual records of payments made elsewhere.
- Separate host, second admin, secretary, private founder and unrelated office exercised. SQL refused self-approval, duplicate pending rent and changes to linked expense. Confirm, withdraw, decline, close and two-party visibility tests passed. Host approval from My Day and private expense review passed both desktop and phone. Inspected the mobile form. Reports next.

## M8 • Reports, scope and comparisons

- Activity, attendance, retention, scheduled capacity, chart completion, paired outcomes, reported adherence, follow-ups and daily earnings/costs. Daily, weekly, month and custom periods compare with prior dates. Links preserve worklist date filters. Report module loads on demand. Deliberately use observed values and deterministic review suggestions. See docs/REPORTS.md for evidence, pricing, omissions and calculations.
- Verified leap-year and date boundaries, missing denominators, true zero scores, repeat patients, blocked hours, unpaid, voided and partial transactions, role and clinic isolation, daily numeric CSV. Desktop, phone, tablet and iPhone-sized WebKit report flows all passed. Visually reviewed chart placement, collapsed mobile filters, corrected PDF legend, confirmed synthetic print content. Added method and net margin detail for final regression.
- 72 node tests passed in the first whole-suite pass. Lint, scoped type checks and build passed. 944 original project files compared with baseline, no changes detected. The release milestone includes isolated PostgreSQL, native platforms, accessibility, resilience, production setup and final end-to-end verification.

## M9a • PostgreSQL and native shells

- Applied 13 migrations as a non-superuser on an isolated PostgreSQL 18.1 instance. Verified 36 RLS tables, no publications, direct role denials, role changes on pooled connections, simultaneous bookings, payments and stock updates. Restored the synthetic backup into a separate database and rechecked permissions. The first trial's stopped empty cluster remains under ignored artifacts/test-postgres-lpDqxq after automated review blocked manual cleanup. Later test clusters closed and cleaned normally.
- Created separate Capacitor 8 Android and iOS shells, icons, protected storage and system bars. Web and copied native bundle checks passed. Debug and dedicated QA APKs built. QA is the only variant permitting loopback development traffic and WebView debugging. Verified both APK configs and a real Android instrumentation test for network, backup and file sharing policies in the isolated Android 15 emulator. No physical device use. Created the emulator under the clinic project, moved its two generated configuration files here and stopped it after use.
- An Android QA WebView test created a local account and practice, registered a synthetic patient, saved and reopened a draft, completed and reloaded the visit, and exercised the native Back handler. Fixed the WebView tester to leave browser settings intact. The server used disposable local auth and PostgreSQL-compatible storage. See docs/MOBILE.md. iOS compilation and physical-device validation remain external.
- Next reduce records transfers, add local and production configuration guards, test interruption recovery, and complete the accessibility and browser checks.


## M9b • Data minimization and retrieval speed

- Replaced automatic bulk downloads of all charts, intake responses, exercise plans, payment details and drawings with separate roster, search, directory, visit list, appointment preparation and single patient queries. Settings, reports, administration and inventory skip the records request. A search opens a scoped lookup only when typing. Follow-ups and draft indicators are filtered by the service. Unpaid filters only appear with a financial permission.
- An isolated PGlite and Express run on 200 synthetic patients and 2,000 visits previously transferred 2,439,330 raw JSON bytes per records request. The same fixture now transfers 38,720 for the roster, 55,720 for the directory, 482,919 for the visit list and 12,222 for the selected chart. Median local warm times were 9, 102, 97 and 7 ms respectively. These numbers are a local regression check, not a hosted latency guarantee. Use npm run test:records.
- Desktop and mobile calendar, Google simulation, visits, clinical intake and payments passed all 12 workflows. Visually inspected mobile appointment review, day and directory. Added RLS and API tests for list fields, scoped visit access, follow-up dates, privacy of preview notes, multiple clinics and assignments. A test initially tried to add another clinician without administrator rights, which the database correctly refused. Corrected the fixture, both projection tests passed, lint clean. Production configuration and resilience next.

## M9c • Deployment guardrails and account checks

- The local option now serves the compiled sandbox over loopback, separate from production and development. The disk-backed smoke test created a synthetic practice and patient, restarted the service, checked stale-session sign-out, signed in again and opened the original record. Private files were unavailable over HTTP.
- Migration 014 adds a server-only session check. In addition to checking the token with Supabase, Express checks the authenticated user's session ID in the same database. No Auth data is exposed to the app. PostgreSQL 18.1 passed the 14-file install and restore, mismatched and revoked sessions, NOINHERIT role and deliberate access/publication failure checks. Four public and server configuration tests passed. Vite includes only explicit public settings. A live readiness check requires a separate unprivileged login with schema, role, publication, version and session checks.
- Added authenticator enrollment, manual key option, wrong-code and retry states, enforced challenge, verified removal, and isolated password recovery including second factor. The real Supabase JavaScript SDK ran against a local HTTP test double and PGlite Auth catalog. Account creation with email verification, challenge, password change, sign-out, removal and revocation passed without contacting a live project. Checked phone layout, enlarged the submit area. No live OTP delivery or authenticator pairing has been tested. Lint and bundle checks passed.
- Next connectivity interruptions and save retry integrity, then accessibility and final cross-platform review.

## M9d • Connectivity and duplicate protection

- Reports failed reads with Retry and keeps in-memory forms open through network loss. Cancellable obsolete reads, bounded requests, online refresh, clear indication when a save cannot be confirmed. Explicit resubmission checks a previously attempted mutation by the same member. Short-lived receipts in migration 015 contain IDs and a key-bound checksum. The database transaction, same-actor read policy, RLS replay and body check prevent duplicate or changed replays. Access links and clinical AI never use acknowledgement replay. No offline PHI store or background transmission.
- PostgreSQL verification passed 15 migrations with 37 RLS tables, six simultaneous retry requests returning a single patient, other race tests and a restore. API test covered registration, appointments, financial entries, visits, changed bodies, rollback, revoked records and expiry. Browsers on phone-sized Chromium and iPhone-sized WebKit simulated dropped responses after commit, read errors, offline editing, retries and sign-out. No synthetic clinical text in browser storage. Eight further mobile flows passed, including stock, recurring costs, rent, messaging approval, questionnaires, booking, visit notes and receipts.
- Next patient navigation, accessible control review, release setup and full regression.

## M9e · Patient workspace and appointment continuity

Compared the same synthetic history at 375 and 1440 px before and after. On a narrow screen the diagnosis, plan, next appointment, balance, contact actions and first progress metrics now fit in the opening viewport. The administrative and clinical background expands in place on phone and tablet, with prior assessments still directly accessible. Wide charts retain the two-column view. The next booking opens the calendar preview with the same permission checks and status controls as a calendar selection.

Two chart projection tests passed, including assignment, cover, desk, other practice, appointment ordering, cancellations, and follow-up removal after rebooking. Four browser profiles passed with light and dark screenshots, viewing the previous response, confirming the visit and returning to the chart. WebKit at iPhone dimensions is a browser simulation. No external calendar was involved.

## M9f · Accessibility, settings, roles and code checks

- Added Settings navigation, separate practice, hours and reminder sections, searchable time zones, and an explicit discard action. Enabled a keyboard skip action, workspace search shortcut and keyboard calendar slot movement. Eliminated hidden booking buttons and preserved precise times for appointments with larger tap areas. Corrected the report definition list, accessible names in compact navigation and cash register, and the tap area for telephone links. Clinical context starts folded on phones to give the pain scale room above the save actions.
- Targeted calendar, role and settings flows passed. Checked accessibility with axe and keyboard interactions at 17 states per profile. All four profiles passed after fixing a collapsed tablet brand link, booking targets, accessible names and labels. No manual assistive-technology certification. Full regression will run after the last note spacing change.
- Confirmed reception and junior workflows in separate signed-in browser contexts, including collection, absence of clinical content in API results, missing assignment, search, direct URLs, prescribing approval and loss of session access after suspension. Added sticky save versus pain-control geometry assertion. API and domain tests passed 78/78. The active React entry graph, Express, tooling and shared modules now pass npm run typecheck, with development types for Express, CORS, pg and supertest. Lint clean. No new runtime dependency in this milestone.

## M9g · Take-home exercise sheets and native printing

Added an illustrated paper plan with program-specific instructions, a practice contact, dose and activity log, plus native receipt and daily report printing. The isolated, self-contained document has no remote assets or embedded access links. Browser print rules hide the rest of the workspace. Capacitor uses @capgo/capacitor-printer 8.1.11. See docs/MOBILE.md and docs/REPORTS.md.

Desktop and mobile runs passed exercise, report, receipt and permission checks. A two-movement plan fit one PDF page and a 30-entry plan spanned six, with all entries in order and the activity log last. An Android emulator run lost its WebView during boot and another timed out on Back. After waiting for the menu title and checking soft-keyboard state, the Android 15 test passed account creation, registration, draft, completion, reload, Back and opening and cancelling three native print previews. Separate app security instrumentation passed. No physical printer, handset or iOS device was used. Type checking and lint passed. 944 source files verified unchanged.


## M9h · Concurrent administration

- Settings and team edits use the exact existing database revision. An outdated edit cannot revert a suspension, role change or updated hours. A periodic refresh keeps pending values in view until the administrator discards the draft and loads the newer values.
- Three API tests and eight desktop and mobile role and settings scenarios passed, including a stale save, live edits, suspension, protected owner, cross-clinic and non-admin denial. Reviewed both responsive conflict bars. In a separate PostgreSQL 18.1 cluster two simultaneous administrator updates returned one success and one conflict for both settings and team changes. The rest of the database and restore tests, lint and type checks passed.


## Review build

A visitor preview on this computer uses http://127.0.0.1:5187 with its own Vite output at artifacts/review, database in private/clinic-local, and a loopback-only Express listener. Run npm run local to start again after shutdown. Browser verification received HTTP 200 and opened the registration form. No reviewer account or patient data was seeded. Automated tests use separate paths and ports. Preview login, records and messages never register a hosted account or contact an external service. Only enter synthetic details. Google, Gemini and WhatsApp operation require separate configuration and approval.


## M9i · Single installer and guarded upgrades

The generated setup/clinic-setup.sql contains all 15 current migration files in one transaction with a preflight for session catalog access, publications and grants. It creates a dedicated restricted login without a password. The Express startup check now also rejects additional inherited or grantable role memberships. No hosted SQL was run.

Two installer tests passed. Disposable PostgreSQL 18.1 verified rollback on absent Auth, accepted an upgrade from 014 to 015, refused a mismatched release and a duplicate setup, installed as a non-superuser, and tested both direct and indirect grants and restoration. All 37 application tables had RLS and none was published. The local sandbox also refuses version gaps.


## M9j · Kinefold branding and phone preview

Used the owner’s original Kinefold mark, wordmark and icons. Updated launch screens, capacitor labels, sign-in, working pages, export names and printed documents. Existing installation IDs stay separate from the prior Kinefold platform. Patient assessment interchange stays compatible. Reviewed the refreshed desktop and phone sign-in screens in both themes. The public operator and privacy pages still need release copy.

Added an isolated Android Preview APK with local web assets, USB-only development transport and disabled WebView debugging. It does not use hosted credentials. The user-invoked phone commands require a single connected phone. They do not replace unrelated tunnels. The emulator variant of the helper accepts only a named QA AVD on the separate server. See docs/MOBILE.md.

Android debug, preview, QA and instrumentation APKs built and Capacitor native assets matched. An initial emulator launch stalled during startup and required waiting for Android System UI. The subsequent native preview install reached the sign-in screen and recovered after tunnel removal and reconnection. The packaged app signed in to a second disposable synthetic practice through a separate emulator test. Three USB tests, two installer tests, type check and lint passed. The 944-file check still matched. No physical device was touched. A combined Android browser-handler diagnostic command was blocked by automatic review, so the default Android browser is not claimed as visually verified. The native preview was tested directly.


## M9k · Guided first visit, workspace surfaces and sticky walkthrough

- Added a dismissible, resumable role-specific guide in My Day, Help and Settings. It works on the real screens, respects edit guards, and leaves actions to the user. The shortcut list follows the same permissions. A hashed local preference keeps different staff and roles separate. No analytics.
- Refined the white and dark reading surfaces, translucent shell and patient balances. Payment review now distinguishes unpaid, unknown historical status and unpriced visits. The patient action area checks permissions before presenting finances.
- Verified the first pass with 88/88 Playwright cases (9.5 minutes). Separating the walkthrough from the animated and lazy content fixed the disappearing controls. Kept controls pinned, shortened hints, added folding and scroll offsets including offline and keyboard states. The chooser has a single inner scrolling list. Visually inspected mobile and desktop. Additional sticky tests caught leftover reduced-motion transitions. Disabled these entirely inside the tour and passed the targeted checks on Chromium desktop, tablet and phone and iPhone-sized WebKit. Guide unit tests, lint and typechecks passed. Preview refreshed, HTTP 200 in light and dark. No real accounts used by the checks.


## M9m · Body map

- Added touch-sized marking tools and quiet front, rear and side landmarks in the original chart coordinates. Tapping once now creates a circle and dragging defines its size. A clinician can accept a side-aware region suggestion, type a different region, undo removal, and adjust a marker with the keyboard. Historical observations retain the same numbering, hand-drawn points and 3D versions.
- Kept the optional 3D reference model. The canvas is clear by default with controls under View controls. Selecting a muscle or joint and Circle creates a resizable area in model space. Scaled circles follow the selected point during zoom and survive a completed visit, timeline and diagram review. The API accepts only the new optional bounded radius. No changes to database tables. The mark denotes a reference location, not an anatomical measurement.
- Reviewed [Cliniko's annotation workflow](https://help.cliniko.com/en/articles/2351214-understanding-the-body-chart-editor) and [W3C pointer guidance](https://www.w3.org/WAI/WCAG22/Understanding/pointer-gestures). All 6 focused unit checks passed. 12 browser checks passed over four layouts across the visit, map and 3D workflows, including the one-tap alternative, anatomical side, undo, zoom and accessibility audit in dark mode. No live patient data. Next up are entry, continuity and exercises. Type checking of the video utility awaits the curated index.

## M9m.1 · Return to Kinefold sign-in and keep navigation continuous

- Reused the previous Kinefold welcome story, wordmark and separate Clinic and Patient choices. Preserved password reset, two-factor and clinic setup. A patient can paste the complete link from this clinic or open it directly. The pasted grant stays in memory and clears on closing the handout. The path, origin and single token are checked before a request. No user registration for handouts.
- Grouped the desktop rail by task, included an icon-only option and kept a labeled tablet rail. The rail, phone dock and guide stay mounted. Focus and pointer intent warm the next section's code only. Pending transitions keep the current page inert until the next page can render. Returning to a list restores the filter, visible range and position. The page effect waits for records and respects reduced motion. A phone test identified a 16px dock shift when a moving page enlarged the layout viewport. Clipping horizontal overflow at the page column fixed it.
- Passed eight entry checks, eight navigation checks including delayed loading and rapid reversal on four sizes, an exact-origin unit test and the local and simulated auth suites (recovery, MFA, expiry and sign-out). Rechecked guide positioning with the new rail. Reviewed screenshots on phone and desktop. Lint and type checking passed.

## M9m.2 · Selection motion

- Added a single measured indicator to segmented filters, patient and template tabs, body sides and tools, marker selection, results and suggested times. Preserved the recorded pain score at each change and moved only an outline on numbered grids. The same mechanism accounts for uneven labels, vertical tools, phone rows and scrollable tabs. A choice reveals itself horizontally without scrolling the entire document.
- Dropdown focus follows the arrow keys. A chosen value slides into place within the same trigger, including the time zone. The control keeps its focus and accessible description. No copy of a previous label or patient details is left in the page. Motion is disabled with reduced motion. Forced colors use a visible selection outline.
- 16/16 browser cases passed on Chromium desktop, tablet, mobile and iPhone-sized WebKit covering selection and the full assessment forms. These exercise pointer, keyboard, long rows, rapid reversals, grid reflow, disabled animations, publishing and patient save. Reviewed the menus and the body tools visually. The first pass caught a legacy motion-duration override which was removed for these selectors. Type check and lint passed.

## M9n · A demonstration for each movement

- Reviewed all 150 movements in 11 regions. Added public YouTube references and the publisher to the existing illustrated library. Compared public title, available description and preview stills to each cue, selected alternatives for mismatches and highlighted 56 variations including equipment and supports. This was not a full playback review. A clinician must check the full video, dose and suitability before sharing. No media copied into the product.
- Visits can now open the library before starting a visit. The clinician can review a link, explicitly include it, enter another, or send written instructions and illustrations only. Save stores a single validated ID. Editing the reference library cannot change a previously assigned URL. No iframe, third-party script, tracking query, prefetch or thumbnail on the chart or the handout. No identifying data in the link.
- See [publisher list](docs/EXERCISE_DEMONSTRATIONS.md), [spreadsheet](docs/exercise-demos.csv) or run npm run exercises:list for a searchable local file. Tested its filters, all 150 links and zero network requests in a 390px browser. npm run check:videos returned 150/150 public metadata matches and no publisher changes on 28 December 2026. Regional playback, future availability and clinical suitability still need review.
- Three unit and service tests passed. The first browser run found that the video label hid the channel from assistive technology. Switched to the visible name, including the publisher. All eight browser workflows passed including a desktop traversal of every link, original cue and variation, opt-in, edit, removal, template reuse, print, private delivery, daily activity, revocation and no remote requests. Six further checks passed after setting actual dark preference on mobile, tablet and iPhone-sized WebKit. No hosted services or real patient records were used.

### 28 December 2026 · Swipe, body diagram and release preparation
Full-width list transitions and touch navigation, 2D exercise lookup and removal of the 3D viewer from the interface. Clinical draft and visit guide now use local entries. Replaced single-user hosting instructions and environment examples. Updated the local preview. Passed lint, typecheck, 90 automated tests, 6 desktop/mobile motion and map checks, web build and bundle scan. PostgreSQL 18.1 installer, upgrade, authorization, concurrency and restore passed (15 migrations, 37 RLS tables). Original baseline 944 files unchanged. Hosted build blocked at check:web by missing Supabase settings. Still verify hosted accounts, SMTP, signed devices, swipe followed immediately by a tab tap, exercise videos with clinician and privacy approval before patient use.

### 29 December 2026, final product polish and regression pass

- Kept the Kinefold identity, Outfit typography and green accents. Cleaned visible punctuation and corrected selected labels. Added branded loading, smoother disclosure and calendar transitions, a neutral calendar event style, high contrast current dates in dark mode and a theme-aware exercise preview control.
- Added country-aware phone entry with E.164 values and a custom follow-up date picker. Fixed the expense summary reducer and included follow-up dates in the clinician visit list response.
- Improved the exercise library preview to use the publisher YouTube link. Grouping by body region and muscle focus stays intact. Restored the patient directory position on navigation while keeping the patient in view.
- Documented the existing clinic invite flow and provider configuration. Gemini clinical generation stays disabled until a compliant, approved provider path is established. Twilio status is surfaced from server configuration without claiming delivery was verified.
- Verified 90 unit and service tests, lint, typecheck, zero npm audit advisories, local persistence and sign out. The final focused Playwright run passed 18 of 18 flows across desktop Chromium, mobile Chromium and iPhone-sized WebKit. This was browser emulation, not a physical device test. No production deploy or live patient data was used.
- Still required before accepting real clinics: set the production public origin and service secrets in Render, validate the real Supabase project and mail flow, complete a real device install review, confirm messaging provider approval and obtain clinician review of public exercise videos.

## 2026-12-30 Kinefold native client

- The React Native app in mobile uses the website's Express API, Supabase Auth and shared clinical rules. It has a distinct package so existing installations and their data stay in place. No change to database ownership or provider access was required.
- The emulator QA build ran with an isolated temporary clinic. Checked staff login, role-specific navigation, scheduling, a patient chart, a draft and completed visit, a shoulder finding, exercise prescription, a private handout, adherence, access withdrawal, expenses, partial receipts, reports and dark mode. Fixed pain scale wrapping and the report chart. Native tests passed 15/15.
- Android 1.0.0 was compiled, signed and installed on the Galaxy A56. Android reported a successful cold launch and confirmed com.kinefold.clinic was in the foreground. No real patient records or staff credentials were used. Verified the service readiness endpoint returned HTTP 200.
- The next update adds directional account transitions, keyboard navigation, local tab gestures, a shared body-region index and illustration highlights, phone entry, a glass dock, animated filters and a loader following the website's two SVG strokes. The website walkthrough passed on Chromium at desktop and phone sizes and WebKit at iPhone size. It covered sign-up, keyboard focus, patient filtering, phone entry, region selection and a linked video. An additional six mobile browser regression tests passed. Root tests passed 93/93, lint and type checks passed, and the web release and local sandbox compiled. The iOS JavaScript and assets exported on Windows.
- Permissions remain the existing presets. Admins can assign jobs and enable exercise prescribing for junior clinicians. User-defined roles and arbitrary role permission editing are not available.
- Release dependencies include a Mac and Apple signing for an iOS device build, signed store releases, and provider testing against a staging clinic. The hosted website requires a deployment to include the matching web changes.

- Android 1.0.1 release built, APK v2/v3 signature and ARM64 package verified, and installed over 1.0.0 on the connected Galaxy A56. Android confirmed the new com.kinefold.clinic activity in foreground. SHA-256: 7A8C0134889BD82BDB1DFA765E4138459A8529C12F447B03CCF371F6E666FE6F. The phone-specific feature implementation has browser regression coverage; Android emulator validation covered the updated sign-in and sign-up states, form entry, and patient filter screens. The offline emulator paused during deeper end-to-end runs, so those specific new native flows should be reviewed on the phone.
- 2026-12-30 (post-1.0.1 splash entrance, custom Pochette dialogs, body-map circle-snap/delete, & organized clinical forms): Smoothed splash-to-home transition (`visited` starts at `[0]`, 2-rAF settle gate in `LaunchSplash.tsx`, `380ms` synchronized entrance animation in `App.tsx`). Added `mobile/src/Dialog.tsx` (`DialogHost` ported from Pochette's `ConfirmDialog`/`AppDialog`, `180ms` open / `150ms` close scale+fade) and routed all `confirm`, `Discard changes?`, and `noticeAlert` dialogs across the entire mobile app through it (zero native `Alert.alert` left). Added `fitDrawnCircle` (`mobile/src/logic.ts` + unit test) so sketching a rough loop in Circle mode automatically snaps to a fitted circle/ellipse on release, plus spring pop-in and `220ms` scale-out + ripple fade delete animation in `mobile/src/Body.tsx`. Organized Visit Note (`Visits.tsx`) into `Assess` | `Treat` | `Plan` `SwipeTabPager` tabs (with imaging/measurements folded and error-tab auto-focus) and clinician Patient Intake (`Patients.tsx`) into `Details` | `Clinical` tabs (with medical background & goals folded). Rebuilt, signed (v2/v3), verified, installed, and cold-launched `artifacts/android/Kinefold-native.apk` (`1.0.1`, `arm64-v8a`, SHA-256 `2A5CF320BEEDF33E0375664B64E8644811AD73AEE4279EACCF0785659AC2E61D`) on Galaxy A56 (`DEVICE_SERIAL`).

## 30 December 2026. Clinic QA in progress

- Existing changes in the new clinic copy include a native Expo project, onboarding and interface work, updated SVG figures and existing mark handlers. These are preserved. Local work only.
- A shared calendar model powers the web and React Native selectors. The selection uses a six-week grid, month and year controls, relative shortcuts, bounds and the practice time zone. Appointment times retain the native time control.
- Shared gesture math supports 1× through 5× magnification, anchored zoom, pan, draggable labels, snapped circles, bounded freehand lines, restoring a move and locating a selected mark. A saved chart prints the full figure. Neither clinical data nor the database schema changed.
- The first browser run identified outdated phone assertions, contrast and motion issues. After corrections all eight new scenarios across the four browser projects passed, plus five date and geometry unit tests. The three synthetic provider suites passed with additional Lebanese Arabic and French cases, opt-outs and stale queue suppression.
- The dependencies of the Capacitor build tools now resolve to patched versions of tar, minimatch and a glob helper. Root and mobile npm audits found zero known vulnerabilities. Final cross-platform, database, documentation and handoff checks follow below.

### Local verification on 31 December 2026

The staff guide and printable PDF cover 15 chapters. Rebuild with node scripts/clinic-guide.js from the root. Browser totals were 145 passes, 2 phone-only skips and five failures initially. All eight targeted retests passed after correcting reduced motion and the inventory date test. See docs/RELEASE_QA.md for root, native and disposable database checks. Native QA verified sign-in, a 200% SVG circle, a private exercise handout with completion and withdrawal and the date dialog on an Android emulator. The parent pager initially claimed horizontal gestures in the dialog. Guarded the parent and checked December to January and back with Day still active using the updated bundle on the QA runtime. Use node scripts/verify-calendar.cjs from mobile with the QA fixture for repeat checks. The iOS Expo export passed. No new production APK was installed or uploaded.
