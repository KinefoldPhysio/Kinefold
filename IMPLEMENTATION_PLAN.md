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
