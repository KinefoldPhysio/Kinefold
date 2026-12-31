# Physio Manager Clinic

Working directory C:\CS\physio-manager-clinic. Read PHYSIO_REQUIREMENTS.md, PROGRESS.md and this file on every resume. All implementation, data, builds and tests stay in this copy. Do not touch the other three repositories. No production deploy, purchases, outbound messages or live patient access during development.

## Source audit and design decision

- The original React 19, Vite, Express 5, Supabase Auth application is the baseline commit 1f7f8d1. The brief was inside PhysioManager. The C:\CS root had no separate requirements file. Keep all patient fields including unexposed legacy email, birth date and medical background. Retain the original intake snapshot, typed answers, editable clinical overview, AI context review and PubMed validation, imaging, VAS, progress, notes, appointment matching, USD cents, payment flags, CSV/report and calendar workflows. Doctor-specific question sets are rows in intake_templates, not bundled medical content. Preserve them during import and retain the original file format, IDs, label text and answer semantics.
- The commercial project evolved those same components. Reuse compatible upgrades to clinical forms, records, accessibility, mobile safe areas, PKCE, password recovery, data validation, anatomy, outcome measures, exercises, expiry-aware inventory, native storage and Capacitor. Its single-owner RLS and administrator/therapist split cannot express the doctor's front desk and independent-practice rules.
- CustomerAutomation has a single-clinic SQLite store, fixed branding, Twilio validation, reminder claims, time-window suggestions, multilingual confirmation and human handoff. Port the useful logic into the shared transaction boundary without copying patient data, prompts with personal details, or operating a second patient database.
- Continue with React web + Capacitor. This retains the clinical forms, accessible web dialogs, WebGL, printing, and account-free exercise links. Keep the original Express and Supabase Auth. Use a private PostgreSQL schema accessed only by Express via pg for transactional booking, audit, outbox, import and row security. Browser clients have no direct grants. A local disposable PostgreSQL environment and isolated local auth harness will run the same services for synthetic end-to-end tests without cloud dependencies.
- A new database only. No in-place upgrades of either legacy database. Additive versioned setup SQL, read-only source import with dry run and rollback checks. One primary practice per professional. Independent practitioners keep a private workspace and separately link to clinic rental terms. Administrative and clinical data live separately. Bind verified identity to each transaction, reduce privileges to a no-login runtime role and resolve active membership in PostgreSQL. Do not trust role or tenant values from the UI. No public buckets or realtime clinical feeds.
- Primary tables cover practices, members, invitations, agreements, patient directory, charts and assignments, intake templates and revisions, sessions, appointments, payments, expenses, inventory movements, exercise plans and grants, integration accounts, messages and review requests, tasks and activity logs. Enforce compound tenant foreign keys, row policies, scoped public handoffs, optimistic versions and auditable writes. Money remains in integer USD cents. Authenticated staff can see only what their job needs. Clinical access requires a practitioner relationship. Junior access is assigned and prescribing is an explicit permission. A secretary may handle intake identity, bookings, balances and messages, never chart contents. Never send user health data to AI automatically.

## Interface brief

Primary colors are paper #ffffff, canvas #f6f8f9, ink #182e31, muted #53676d, accent #176957 and rule #e2e8ea. Dark equivalents use charcoal surfaces, lighter type and mint accents. Keep Outfit and Lucide, legible 14–16px controls, tabular digits, restrained borders and neutral selected segments. Provide focus, pressed, offline, slow, empty, retry and reduced motion behavior. No skeleton placeholders. Prefer one aligned working surface with a contextual inspector to repeated metric panels. Avoid opaque overlays on active charts. Phone navigation floats above the safe area and gets out of the way of forms.

Desktop layout
    [practice rail] [date, workspace search, actions          ]
                    [time   appointments     | next action    ]
                    [       detail rows      | visit preview  ]
Phone layout
    [date / search] [next patient and action] [today timeline] [pending work]
    [Day   Calendar   Patients   Visits/Desk   More]

The first idea, a revenue dashboard with shortcuts, duplicates financial reports and hides urgent notes. Use the chronological visit as the organizing unit. Keep attention items linked to the correct patient, time and action. Calendar and My Day share one inspector. Use a compact administrative variant for the secretary. Clinicians should see the last response and next plan before opening Quick Fill. Distinguish documentation from attendance and charges.

Workflow references
- [Jane day-end procedures](https://jane.app/guide/day-end-procedures-for-practitioners) and [Cliniko treatment note status](https://help.cliniko.com/en/articles/9016974-see-which-appointments-have-completed-treatment-notes) inform appointment-specific missing and draft states.
- [Cliniko user roles](https://help.cliniko.com/en/articles/1087327-user-security-roles) informs separation of scheduling and clinical information.
- [Physitrack program builder](https://www.physitrack.com/home-exercise-program-builder) and [EasyLink](https://support.physitrack.com/article/2005-physiapp-easylink) inform a focused exercise handout with video fallback. We use individually revocable links.

## Milestones and evidence gates

1. Foundation (§1–3,16–17). Fresh copy, baseline, audit, project and test harness, secure account and clinic roles (§6), membership, agreements, role-specific navigation. Validate with multiple clinics and direct SQL isolation tests.
2. Clinical directory and central assessment library (§7,16). Register, assign, intake, publish, customize, preserve history and medical information. Import original workspace with explicit source and destination. Verify historical snapshots and secretary redaction.
3. My Day and calendar (§4–5). Operational timeline, day/week/month, multi-practitioner scheduling, recurrence, drag and accessible form alternatives, availability, conflicts and clinical preview. Multiple Google OAuth accounts, permissions, independent visibility and two-way sync. Test provider contract and failure recovery offline.
4. Clinical sessions and maps (§8–9). Quick Fill with editable carry-forward, save drafts, missing records, original clinical AI, progress, anatomical selections and drawings. Verify linked appointment to session to history.
5. Exercises (§10). Catalog, muscle filters, reusable structured prescriptions and demos, expiring revocable links, patient completion. Verify scoping and mobile no-login page.
6. Communications (§11). Guarded administrative automation, human approvals, cancellation, confirmation, schedule alternatives, inbox, takeover, reminders and delivery history. Test real handlers with simulated transport.
7. Operations (§12–13). Payments, methods, budgets, costs, recurring expense logic, stock, purchases, equipment maintenance and optional agreements. Verify privacy, concurrency and deduplication.
8. Reports (§14–15). Date comparison, operational, clinical, financial and documentation reports, exports, evidence-based insights. Validate denominators and missing data.
9. Release pass (§16–18). Run automated tests and local database isolation, web build, native checks, responsive, visual and accessibility passes, privacy and deployment guides, verify source hashes. Record exact tested versus external integrations. Each milestone includes implementation, tests, visual review for user-facing changes and fixes before close.

## Scheduling decisions before migration 004

Use exact UTC instants with a practice time zone and half-open intervals. Generate repeating dates from local wall times to handle DST. Reject ambiguous times, closed hours and scheduling conflicts. Use database advisory locks and a definer trigger for conflict checks across staff, rooms and patients. Allow independent renters to see room names and free/busy intervals through their agreements. Do not share names, notes, financial records or other customer information with the host. Clinical previews come from authorized charts and visits only. Keep completion, attendance, documentation and payment independent.

Allow separate Google connections per practitioner with explicit read-only or editing authorization. Limit writes to individually linked clinic appointments with an opaque ID and generic title. Respect calendar access roles. Reconcile per-event changes using ETags, deferred retries and visible conflicts. Never silently overwrite a local change with an overlapping appointment. See [Google Calendar authorization](https://developers.google.com/workspace/calendar/api/auth), [Google OAuth](https://developers.google.com/identity/protocols/oauth2/web-server), [calendar listing](https://developers.google.com/workspace/calendar/api/v3/reference/calendarList/list), [sync](https://developers.google.com/workspace/calendar/api/guides/sync), [versioned updates](https://developers.google.com/workspace/calendar/api/guides/version-resources) and [event creation](https://developers.google.com/workspace/calendar/api/v3/reference/events/insert).

## Clinical decisions before migration 007

Visits already contain all legacy columns. Preserve the visit author, patient and optional appointment as an immutable identity. Permit assigned colleagues to read, and only the author to write. Track revisions of amended notes in a clinical history table. A completed visit requires treatment text. Allow partial drafts. On completion of an appointment note, update attendance in the same database transaction. An appointment may have one visit, and cancelling a documented appointment requires prior review. A deleted visit returns a completed appointment to the missing queue. A chart deleted by its authorized clinician also removes dependent history. Audit metadata remains separate. Keep payments in their own relation, with their own version so editing a clinical note cannot overwrite what reception just collected. Use a consistent USD cents representation.

One unified editor retains the original history and response, symptoms, pain score, MSK imaging, findings, treatment, plan, notes, patient goals, original review-only AI aids and per-session charges. Quick Fill offers selective carry-forward, with a visible review step and no implicit claim that previous care was delivered again. Body chart findings use normalized coordinates, the original commercial atlas reference, and optional polylines or ellipses. No raster images or patient drawings in public assets. Patient recovery compares observed values with the same units. No outcome predictions.


## Exercise access before migration 008

Visit.program is a structured snapshot. Preserve free-text plans. Prescribers set exercise name, sets, repetitions or time, frequency, resistance, instructions and optional clinician-selected YouTube reference. No automatically chosen dose. Keep original reference illustrations and written cues available offline within the open handout. Shared templates exclude case notes. Reusing a template copies it into a visit. Subsequent edits cannot alter an existing patient's instructions.

Use one revocable grant per completed visit. The prescriber checks the handout and verifies consent before creating a time-limited link. Rotate to replace an existing link. Store a digest only. Send the random capability in a [fragment](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment) to a separate patient view, with no analytics or automatic third-party video loads. Exchange it via POST with no-store. Apply [token and request throttling guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html), expiry, assignment, activity, version, and revocation checks on every request. The grant allows access to explicit program fields only and one daily check per exercise in practice time. No directory, identity, assessment or notes access. The manual [WhatsApp](https://faq.whatsapp.com/5913398998672934) handoff keeps the token out of the WhatsApp compose URL. The user confirms the recipient and pastes the link, or uses the native share sheet. Never auto-send. No additional patient signup.

## Communications before migration 009

One optional WhatsApp sender per practice. Bind server-configured sender to exactly one practice. Verify [Twilio signatures](https://www.twilio.com/docs/usage/webhooks/webhooks-security) against fixed public HTTPS callback URLs. Accept no browser supplied identity for incoming events. Require a unique opted-in patient and properly formatted international number. Suppress duplicate numbers, out-of-date identity, suspended senders, stopped or archived recipients, inactive appointments, human takeover and outside-window free-form replies. Follow [WhatsApp template and 24-hour window rules](https://www.twilio.com/docs/whatsapp/key-concepts) and [delivery callbacks](https://www.twilio.com/docs/messaging/guides/outbound-message-status-in-status-callbacks). Production transport requires separate activation and can incur charges. Manual call requests and handoff work without a provider.

Use CustomerAutomation's short multilingual confirmation, time window grouping, opt-out and durable claim principles. Local intent retrieval serves general administrative replies using only practice settings. No patient message goes to an LLM. No symptoms, diagnosis or treatment advice. Never store the original inbound message on a desk-readable row. Classify unmatched language as confidential for assignment-only clinician review. Conversations have separate, private text and administrative event tables. Surface the next action, delivery and takeover status. Requests use a single pending change per appointment, signed-in human decision, original appointment version and fresh conflict validation before commit. Approved or declined requests queue a notice only in the valid customer window. A booking edit supersedes any open request. Ambiguous delivery is never retried unattended.

## Operations before migration 010

- Keep the original USD cents, unknown/received/not-received semantics and service date. Separate collection dates for cash reports. Do not infer a receipt date for historical payments without one. Reception receives a minimum billable list of completed visits or completed appointments without a note, excluding medical text. Tie a payment to the appointment as well as the visit, when available. One charge per visit or appointment. Assigning a note later cannot create a duplicate. Show staff booking and payment permission separately. Existing admin, desk and senior own-charge policies remain. Junior has no financial permission.
- Allow one-step full payment plus itemized instalments for collection over time. Keep itemization scoped to its charge with DB checks on totals, atomic version changes, no overpayment and RLS-protected correction history. No card processor or bank connection. Collection events, service pricing, pending amounts and refunds/corrections must remain distinguishable. The reporting source expands installments by actual collection date.
- Admin costs, month budgets, recurring due dates, inventory and maintenance stay inside one practice. Recurrences produce open obligations. Only confirmation records an expense. Lock a stock row during a movement, validate balances and record purchase or maintenance cost once, linked to that movement. Isolate independent practice terms, access and books. Rent is a recorded offline settlement with a reviewable monthly basis, never an automatic funds transfer.
- Reuse the existing commercial inventory balance, expiry and threshold rules. New generic stock and financial tables are owner-only. Patient-facing payments are handled in a separate navigation item. No mandatory employee split or automatic owner distributions.

## Independent rents before migration 012

The private practitioner records a payment they have already made. The host administrator confirms or declines the entry. Store the agreement, billing month, rent value, method, payment date and review state. The host never receives visit, patient or payment line items from the private office. A percentage and rent figure can reveal the approximate size of the underlying collections. Explain this before sharing. Calculate privately on dated receipts for that practitioner in the month since the start of the agreement in their own office time zone. Fixed rent is per calendar month without automatic proration. The two parties should agree on the first month and any corrections outside the system.

One pending or confirmed entry per agreement and month. Verify terms and amount in the database, lock the agreement for changes, permit a renter to withdraw a pending item and restrict confirmation to the host. Confirmation writes a protected rent expense in the independent practice and a single income entry on the host report. Keep past amounts intact when ending a link. Never debit, transfer, invoice or process funds.


## Reports before migration 013

One read-only report service uses the same database identity and row policies. Only administrators see clinic income, expenses and aggregate note completion by practitioner. Reception sees booking statistics including workload by practitioner. A clinician can inspect their own schedule and the clinical information they are authorized to treat. An administrator's unassigned patient details must never be returned through the reports service. A narrow database function counts notes for completed bookings by practitioner without returning patient identity, notes or visit details.

Reuse the original date helpers, USD logic and period types. Allow day, calendar week, month and up to a year of arbitrary dates. Compare elapsed weeks and months with the matching prior period. Use the clinic’s time zone for calendar dates. Compute daily activity and weekly/monthly trend totals. Separate unresolved attendance, completed appointments, standalone notes, new patients by first completed appointment and returners from the prior period. Capacity is an estimate based on current configured hours minus blocked time. Flag incompatible historical schedules. Use only matched patients with repeated observations for pain change. Show clinician-specific follow-up tasks in the protected patient workspace.

Use actual collection dates and expense dates. Show rent separately, no duplicate expenses, no hidden assumption about missing prices, unknown payment status or unrecorded collection dates. Define net cash clearly, excluding outstanding balances and future reminders. Limit budget comparison to a single billing month. Do not allocate clinic-wide overhead to individual practitioners. Display evidence-backed observations with links, denominators and no diagnostic inference. Export structured numbers with no patient identity or clinical free text, following [OWASP spreadsheet guidance](https://owasp.org/www-community/attacks/CSV_Injection). Check print layout and mobile sharing.


## Release verification sequence

1. Apply the one-file schema to a new local PostgreSQL 15+ cluster with a non-superuser installing role. Run the backend under a separate login without inherited privileges. Verify actual simultaneous requests, tenant and role isolation, publication restrictions, compound foreign keys and rollback. Restore a disposable dump. Leave hosted projects untouched.
2. Supply production and sandbox configuration checks. Audit auth, request size, permissions, offline, expiry and sign-out, private asset serving and export. Verify legacy migration integrity. Use the industry references in the release docs as engineering guidance. Require operator decisions for live medical data and retention.
3. Configure separate Android and iOS app identifiers, native styling and safe release gates, then build locally with the available SDK. Check touch devices and native interactions separately from browser simulations.
4. Verify repository status, lint and type coverage. Complete cross-browser and accessibility QA for main roles, empty/data/error states, phone/tablet/desktop and light/dark. Recheck original project snapshots. Document run, backup/restore, migration, deployment, external inputs and exact remaining limits.


## Record projections before M9b

The unfiltered endpoint sent 2,439,330 bytes on an isolated fixture of 200 patients and 2,000 visits even on pages with no need for clinical history. Replace that endpoint with strict, RLS-aware query shapes. Default to a registration roster without clinical or financial fields. Patient and visit routes must identify one chart. Preserve duplicate detection on edit using a separate minimal list of names and phone numbers. Return signed visit date and open balance totals for directory sorting, and narrow appointment previews to the relevant visit, previous visit and draft count. Settings, team, operations and reports should issue no general patient request. Search should look up minimal authorized fields when opened. Repeat the same fixture and verify that no scope returns another patient’s clinical details. No historical data or permissions are removed.


## Server release gate before migration 014

In a hosted deployment, use a dedicated PostgreSQL login which can explicitly select pm_runtime and pm_worker and cannot inherit privileges, bypass RLS, create roles, own the schema or expose records directly. Add a read-only version grant for the worker, plus a locked-down function returning only whether the verified user's session exists. Set the user identity explicitly in the same transaction. Use Supabase's documented [revoked-session check](https://supabase.com/docs/guides/auth/sessions) after provider verification. No writes to auth tables. Refuse to authorize if Auth is absent. Keep local synthetic authentication entirely separate.

At startup and readiness check login privileges, schema parity, row security and absence of clinical publications. Require HTTPS app, API and Auth origins in hosted configuration, explicit proxy trust, production credential checks, and a private Express service environment. Validate with a separate self-contained PostgreSQL cluster and an HTTP test double for hosted Auth. Store no secrets in generated SQL or native bundles. Where an authenticator is enrolled, require a verified second factor on the server before opening a practice. Login, enrollment, removal, code confirmation, recovery, sign-out and expiration must all have a working path.


## Interrupted saves before migration 015

Protect the transition between commit and response. A write can succeed in PostgreSQL and still look unsuccessful on a phone. Reuse the existing expense submission ID and unique constraints. Add a short-lived operation receipt keyed by the active member, practice and a random form key. It contains a key-bound request checksum and saved identifiers only. Keep clinical text, money amounts, messages, access tokens and full responses out. The pending key stays only in memory in that open form. Serialize concurrent retries in the same transaction. Recheck current role and record visibility before acknowledging a replay. Refuse changed input for an already committed operation. Keep optimistic record versions and explicit draft saving. Do not automatically transmit offline edits or persist medical forms into browser storage. Expire receipt metadata after 48 hours with a scheduled database cleanup in the existing server process. No additional service.


## M9e–f · Responsive and access review

Keep the patient header compact and use the same appointment preview in the calendar and patient workspace. Use keyboard-accessible shortcuts to free time and Settings sections. Follow the W3C guidance on [keeping focus visible](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum) and [target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum). Apply [Playwright and axe](https://playwright.dev/docs/accessibility-testing) to the main flows, supplemented by explicit interaction tests. Check major breakpoints, focus movement, day grid, payment privacy, suspended access and user-specific permissions.

Run TypeScript with checkJs across the active application entry tree, server and scripts. Keep the separate baseline outside the shipped application. Make API option types explicit. Keep Supabase-specific account operations separate from local testing. Synthetic calendar keyboard, settings, permission and accessibility tests form part of the repeatable browser suite.


## M9g · Paper handoff

Reuse the assigned exercise program and illustrated library in a printable plan. Keep draft notes, payment state, names of other patients and online credentials out of the handout. Restrict browser print styling to the document and submit an isolated HTML document to native print. Verify that the long plan paginates, that receipt and report access remains role-limited, and that nothing prints automatically. Exercise Android system preview and cancellation on the isolated QA emulator. Confirm Apple output on a signed Apple build before release.

## M9h · Concurrent administration

Patient, visit and financial revisions already protect saved edits. Apply the same principle to access and scheduling settings. Use an opaque revision from the existing database update timestamps of members and practices. A second administrator saving an outdated form must receive a conflict, with a deliberate way to reload current values. Preserve unsaved settings during background refresh, leaving the server's permission checks in control. No schema or authorization expansion is necessary.


## M9i · Installation and upgrade safety

Generate a reproducible, credential-free Supabase installer from the ordered private schema files. Require a fresh application database with a readable Supabase session catalog and no existing clinic roles. Create a dedicated clinic_api NOINHERIT login without a password in the transaction. A separate administrator sets the password with psql before starting the service. Keep the database owner and authentication roles out of application settings. Allow a separately generated additive release upgrade only when pm.versions matches a known ordered prefix. Test the exact shipping setup, failed preconditions, incremental transaction and restore on a disposable PostgreSQL instance. Keep all live databases untouched.


## M9j · Kinefold and phone review

The owner requested Kinefold by name using the existing icon. Use the same supplied SVG mark for the web workspace and public documents and derive launch icons on a plain light field with safe inset for masking. Keep the separate application identifier app.physiomanager.clinic, database names and original assessment interchange format so this build cannot replace the previous Kinefold or break form transfers. Verify device labels, small and large icons, login, My Day, portal, print previews and both themes. Provide a user-operated Android USB preview with explicit device and disconnected-phone handling, without using the physical device or exposing the loopback service to a network. Preserve the normal HTTPS release path.


## M9k · First use and visual hierarchy

Review the principal flows again in light and dark, starting with My Day, preparation and a new visit. Provide a small optional guide at first use. The content follows the active role, assigned duties, prescribing rights, and a private rental agreement where relevant. A beginner can walk through real screens with contextual instructions. Experienced users can choose shortcuts. The guide never invents records, sends messages, selects a real patient or makes changes. It respects unsaved-edit guards. Store only a step and display preference, keyed separately per user, role and browser on that device. No analytics. Reopen from the workspace and Settings.

Keep Outfit, Lucide, Kinefold, the existing green for action text, white paper and neutral controls. Put optical depth and restrained motion on the navigation and controls. Keep clinical text at full contrast. Use a white working canvas in light mode, dark surfaces in dark mode. Include a high contrast, no-blur fallback and respect reduced transparency and motion. Review both [Apple’s materials guidance](https://developer.apple.com/design/human-interface-guidelines/materials) and [optional onboarding](https://developer.apple.com/design/human-interface-guidelines/onboarding). Check focus around the floating controls using [W3C's sticky control guidance](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum).

First layout attempt would have placed a full onboarding card above all appointments. It hides the same day’s work for returning staff. Instead use a single compact invitation, a guide index, and contextual, nonblocking steps that move through the working area.

    [Clinic name                        Search     Guide]
    [My Day                       Appointment    Patient]
    [A quick introduction for this role           Try  ×]
    [Today’s schedule               | Needs attention   ]
    [Next appointment               | Quick actions     ]


### M9k.1 · Keep the walkthrough in reach

The step previously shared the page animation and vanished during a download or a route change. Moving to a control scrolled the instructions out of view. Keep a compact walkthrough bar above the moving page, with persistent controls and progress, a folding tip and a single scrolling list inside the guide chooser. Only scroll when the control needs revealing. Reserve space for both the walkthrough and the dock, including safe areas and the offline notice. Keep quick changes, slow routes and reduced motion in the browser checks. Preserve discard confirmation and independent role guides.


## M9m · Kinefold entry, navigation and clinical marking

Return to the existing Kinefold welcome, Patient and Clinic choices, two-column story and focused phone sign-in form. Preserve this platform’s account recovery, optional authenticator and password controls. Clinic is a display preference only. Patient opens a revocable exercise handout with the clinic-issued link and still needs no account. Validate the origin and fragment locally and send only the grant to the same application API. Keep direct handout links working. Keep the desktop rail white, with intentional groups, compact labels, keyboard access and a quiet collapsed version.

Simplify the body map around one drawing area and a single finding editor. Keep the four views, the original 180 by 360 coordinate space, patient laterality, mark order and all old drawings. Add understated front, posterior and side landmarks drawn in SVG. Keep 3D available on demand, with the less-used controls behind an explicit menu. Allow an area to be indicated around a selected 3D landmark, persisted and reviewed at different zoom levels and on the 2D diagram. Add an optional bounded radius in the existing JSON atlas object and keep version 1 points valid. Circles are approximate annotations, never physical measurements. No SQL or access change. Test saving, reopening, role protection, partial selections, dark mode and touch use.


### M9m.1 · Navigation continuity

Preserve the active screen until its lazy route is ready using React's [transition and Suspense model](https://react.dev/reference/react/Suspense). Keep the rail, walkthrough and mobile dock mounted. Use small, short fades and direction with a reduced-motion path, plus focus and list position checks. Recheck loading and edits on rapid navigation.

### M9n · Demonstrations for the full exercise library

Check all 150 exercise IDs including the seven original movements. Use public publisher information and YouTube availability to shortlist examples. Match starting position, support, equipment and movement against the original cue. Make variations visible, require a professional choice before sharing, keep library illustrations usable without a network and avoid automatic contact with YouTube. Never request third-party thumbnails or embeds while viewing charts. Preserve existing programs and custom clinician links. Export the inventory with the movement, clinician's own cue, public video URL, source and review notes. Provide a repeatable check of the public metadata independently of authenticated workflows.


### M9m.2 · Sliding selections

Keep the existing Radix selects, keyboard controls and native date/time pickers. Animate a new value in the same trigger on selection, including the clinic time zone. Move a single indicator inside each mutually exclusive group, measuring the actual target for unequal labels, horizontal scrolling, wrapped rows and vertical map controls. Keep independent toggles independent. Preferences for reduced motion and forced colors take precedence. Check on phone, tablet, desktop and WebKit, covering quick reversals, keyboard changes, overflow and resize. No patient text or form input is copied for an animation.


### M9o · In-page continuity

Keep the active control, search and header stationary. Slide the results in the same direction as the selection and adapt the height on changes between a short list and an empty state. Handle quick changes and keyboard use without copying private data to an outgoing screen or animating each keystroke. Use the same timing across the visits list, record, finance and operations views. Preserve the body-map coordinates, focus and list scroll. Smooth the calendar paging, opening and dismissal of dialogs, collapsible panels and accessibility alternatives. Verify animation frames, narrow layouts, patient details, busy states, dark theme, and a true no-motion path.


### M9o.1 · Full-width swipe and 2D-first chart

The clinician asked for a true edge-to-edge swipe and a single, clearer diagram. Replace the short slide with a gesture-driven two-panel transition. The adjacent panel is rendered only during the gesture from already authorized records, inert and hidden from assistive technology, then unmounted. No screen capture, persistent cache, cloned form or extra read. Respect horizontal intent, vertical scrolling, taps, browser back edges and reduced motion. Keep buttons as the single-tap and keyboard alternative.

Retire the 3D viewer from the product. Preserve laterality, the exact 2D positions, drawing geometry, original atlas metadata, historical labels and projected areas. Surface muscle selection and matching exercise actions directly alongside the single active mark, without opening a 3D scene. Keep prior programs, the four viewing sides and saved visit review interoperable. Keep attribution for retained assets. Verify that mobile and web bundles no longer fetch or package the 3D scene.


### Release gate and diagram update
Use the 2D projection for existing anatomical annotations and new marks. Keep the reference mesh outside public assets. Require new staging Auth, restricted PostgreSQL and successful readiness before promotion. Validate signed mobile apps independently.

### Final polish and release checks, 29 December 2026

- Kept the existing React, Capacitor, Express and Supabase design. The Kinefold visual identity remains white with Outfit and green accents.
- Completed the final responsive pass for phone fields, follow-up date entry, calendar readability, exercise preview, page disclosures, loading and returning to the patient directory.
- Corrected the expense reducer and clinician visit projection for follow-up dates.
- Verification: 90 unit and service tests passed, lint and typecheck passed, npm audit reported zero vulnerabilities, the local persistence check passed, and the final targeted browser run passed 18 of 18 on desktop Chromium, mobile Chromium and iPhone-sized WebKit.
- External release gates remain. Configure production secrets and public origin, verify Supabase Auth and mail, obtain actual clinic and clinician review, and test signed Android and iOS builds on physical devices. Provider delivery and Google OAuth production approval require external credentials and approval.
### Mobile continuity and WhatsApp sender controls, 29 December 2026

- Keep React and Capacitor. Load the requested tab's permitted data and code together. Carry only the current date range while a request is pending, with action guards. Leave chart, record and conversation access scoped to exact paths.
- Preserve the 180 by 360 anatomical coordinates, patient program video choices, appointment validation, and role-filtered navigation. Test thumb-sized controls on phones, visual contrast, keyboard paths, Back, swipe ownership, hidden loaders and delayed requests.
- Proposed migration 017 adds nullable sender numbers to the existing private practice, conversation and message tables. A clinic administrator may choose only from a server-approved list tied to their own practice. The public phone field is separate. Use the existing practice revision, admin update policy and audit entry. Do not store any Twilio credentials here.
- Pin each queued message and conversation reply window to its business number. Reject other clinics' numbers at the API, recheck sender and consent at delivery, reject unsolicited incoming routes, and process opt-outs from retired numbers still in the clinic's approved list. Check signed status receipts against the sending number.
- Keep the single-number configuration compatible. Test isolated clinics, role restrictions, sender changes, delivery, opt-out and failed previews with synthetic fixtures. Generate the local upgrade script and installer without running a migration on production.

## Native phone release

Build Kinefold in mobile/ as a separately installable Expo and React Native app for Android and iOS. Keep the web service and prior phone build available throughout. Preserve the API, data model, doctor-reviewed clinical fields, grants, Supabase authentication and private program links. No schema change for native.

Design pass

- Use Outfit throughout. Use paper #ffffff, ink #182e31, pine #176957, secondary #53676d, hairlines #e2e8ea and a black night surface. Use cool event tints, a clear number for today and explicit status text.
- Align time and patient rows to a shared gutter. Give the next visit priority over a grid of metrics. Put actions at the point of care. Retain the fold of the K on sign-in.
- My Day | Calendar | Patients | Visits or Inbox | More. Use a platform pager and persistent in-memory tab state with a moving dock selection. Push full-height chart, appointment and note screens on a native stack. Use real date and time pickers, keyboard avoidance, selection feedback and reduced motion.
- Review against the brief. Avoid a wall of cards or repeated full-page loading. Prioritize the next appointment and the next session reminder. Use a flat grouped list for secondary work and full screens for editing.

Milestones

1. Isolate dependencies, branding, navigation, authentication, role and permission gates. Prepare standalone builds and an isolated local QA variant.
2. My Day, booking, schedule, directory and patient records. Verify clinic time zones, safe updates and back navigation.
3. Visits, body findings, exercises, sharing and recovery. Preserve active intake questions, historic responses and note content.
4. Clinic operations, messaging, team, admin and reports. Reuse business rules and verify permission boundaries.
5. Install, exercise and visually review synthetic Android workflows, check both bundles, document release and iOS device requirements.

Build and acceptance decisions

- Use separate identifiers for the emulator and phone. Ship only the signed ARM64 build to the Samsung. Verify the manifest, signature and public settings before installation.
- Keep the web service and database as the source of truth for both clients. The emulator uses a disposable local clinic. Validate login and sharing on staging with controlled accounts before releasing to clinics.
- Record native compilation, simulator execution, actual device execution and store distribution separately in PROGRESS.md.

## 30 December 2026. Clinic launch review and shared controls

**Scope** Keep the React web and Expo native clients on the same Express API. Build and test locally with generated patients and an isolated messaging transport. Keep the deployed clinic and the original projects untouched. Compare the Pochette calendar interaction only, with Kinefold typography, colors and accessible labels.

1. Record the existing release, build configuration, local modifications, release gates and isolated tests. Retain the previous signed binary outside version control.
2. Share the calendar's civil-date rules and the SVG map's gesture geometry between clients. Render with the controls of each platform. Preserve saved percentage coordinates, existing body diagrams, historical atlas marks and visit schema. Do not persist the screen's zoom level.
3. Check safely handling a second finger, cancellation, point selection and movement, drawn loops and strokes, undo, review, printing, accessible labels, key navigation, Beirut midnight and form limits. Recheck payments, visits, chart access, recovery and calendar flows.
4. Exercise role separation and messaging using signed synthetic callbacks. Keep the automation deterministic, enforce consent and explicit appointment intent, support local numeric input and reject stale automatic summaries. No live messages.
5. Include specialist and staff workflows in the clinic guide. Record exact repeatable checks, launch dependencies, outstanding operator work and the state of the signed build. Production configuration and patient-data migration are separate decisions.
