# Kinefold Project Handoff

Updated: 31 December 2026

## Current state superseding older release notes

Work only in C:\CS\physio-manager-clinic. Changes are prepared on review/clinic-controls-and-startup. No production deployment, live messages, customer data changes or hosted migrations. Preserve existing changes. The last physical install reported below was 1.0.1. Source is now 1.0.2 code 3. The new Android builds in this pass target the isolated QA package only. Do not distribute the QA file or call the prior ARM64 artifact current.

Read docs/RELEASE_QA.md, docs/CLINIC_GUIDE.md and docs/MESSAGES.md first. The 16-page staff PDF is generated from the guide by node scripts/clinic-guide.js. Evidence logs are in artifacts/clinic-qa-1230. Use only fictional identities.

- The shared date model in src/lib/date-selection.js serves src/components/DatePicker.jsx and mobile/src/CalendarPanel.tsx via mobile/src/ui.tsx. Appointment, Calendar/Schedule, Visits, Reports/Finance, Inventory, Inbox, Rent, Payments and Expenses use the clinic date with field limits. Only time still uses native controls. Android parent pagers must respect useModalGestures in SwipeTabs.ts and SwipeTabPager.tsx.
- The SVG view uses src/lib/map-viewport.js and markings.js, src/components/BodyChart and MapSurface and mobile/src/Body.tsx. Do not persist screen coordinates or move legacy atlas pins. Tests live in tests/clinic/clinical-controls.test.js and tests/flows/clinical-controls.spec.js.
- Mobile App.tsx, Dialog.tsx, dialog-actions.ts and tests/dialog.test.mts guard confirmation lifetime. Absent hosts never imply consent. PageMotion and shell/calendar styles cover reduced motion and dark contrast.
- server/conversations.js, conversation-language.js, office-replies.js and whatsapp.js implement explicit appointment inquiries, stale reply suppression, opt-out fixes and local command variants. tests/clinic/communications.test.js uses synthetic signed provider callbacks. Hosted readiness remains unverified.
- Root package-lock.json patches three transitive tool dependencies. Mobile config and package version advanced. Root test-auth and test-local harnesses and identity, reports, navigation and operations browser tests now reflect current controls.
- Next follow docs/RELEASE_QA.md. Run npm run release:android from mobile for a current signed ARM64 build, then npm run verify:android before considering a physical install. An iOS export passed on Windows, Apple signing and device QA remain. Only publish with explicit approval.


### Local verification on 31 December 2026

The staff guide and printable PDF cover 15 chapters. Rebuild with node scripts/clinic-guide.js from the root. Browser totals were 145 passes, 2 phone-only skips and five failures initially. All eight targeted retests passed after correcting reduced motion and the inventory date test. See docs/RELEASE_QA.md for root, native and disposable database checks. Native QA verified sign-in, a 200% SVG circle, a private exercise handout with completion and withdrawal and the date dialog on an Android emulator. The parent pager initially claimed horizontal gestures in the dialog. Guarded the parent and checked December to January and back with Day still active using the updated bundle on the QA runtime. Use node scripts/verify-calendar.cjs from mobile with the QA fixture for repeat checks. The iOS Expo export passed. No new production APK was installed or uploaded.

## Earlier handoff from 30 December 2026

## Start here next session

Continue in `C:\CS\physio-manager-clinic`. Read this file, then `IMPLEMENTATION_PLAN.md` and `PROGRESS.md` before editing.

The original application at `C:\CS\PhysioManager` is preserved. Keep it untouched. This project has a React web client, Express API and Supabase Auth/PostgreSQL integration, plus the separate Expo/React Native client in `mobile\`. The newest native client is Android 1.0.1. It was built, signature-checked, installed over 1.0.0 on the connected Galaxy A56, and launched successfully.

Current changes are local and uncommitted. No production deployment or push was done in this work. The updated website therefore still needs a normal review and deployment before hosted users see the matching interface.

## Product and architecture history

The project began as the separate Kinefold commercial-platform copy, retaining the useful clinical product and branding while keeping the original project intact. The intent is to support web and native mobile from the same clinic API, with multiple clinics and staff accounts, rather than to point both clients at separate data stores.

- The web app remains React with the Outfit typeface, white-first Kinefold visual identity, mint-green accents, an optional dark theme, and responsive desktop/tablet/phone layouts.
- The API remains Express. Supabase Auth handles identities and PostgreSQL stores clinic data. The client uses the established API and permissions. No production database migration was added as part of the native-client work.
- Clinic membership, practice setup, preset staff roles, invitations, role-filtered access, patient and clinical workflows, operations, and finance belong to the existing platform. Production service configuration stays in environment variables. Never copy credentials or patient records into this handoff.
- The former Capacitor client remains in the repository. The new native application is a parallel client in `mobile\`, with its own app id (`com.kinefold.clinic`) so it can be installed alongside the earlier app and uses the same Express API and clinic account.

See `README.md`, `docs/MOBILE.md`, `docs/DATABASE.md`, and `docs/INTEGRATIONS.md` for setup and deployment details. Read the live files for the latest instructions.

## Work completed across the project

### Foundation and clinic platform

The project carries forward the Kinefold brand and the prior clinical application, then adds the commercial multi-clinic foundation. The implemented platform includes account access, practice setup, staff invitations and memberships, preset team roles, patient records, appointment scheduling, clinical visit documentation, assessments, body findings, exercise plans and private patient exercise links, plus clinic operations and financial workflows.

The existing web backend and database access rules are the source of truth for both clients. Review current migrations and server authorization in the repository before altering permissions or the database.

### Web improvements in the current local change set

The website was kept in step with the native interactions and visual direction:

- Exercise library navigation uses body-region groups and the shared body-region index and illustration.
- Phone entry combines region/calling code and number with phone formatting.
- Sign-in and sign-up have directional transitions.
- Single-line form fields advance on Enter where there is another suitable field. Multiline clinical writing remains multiline.
- Patient filter transitions and shared segmented-choice swipe behavior were improved.
- Existing Kinefold palette and styling remain in place.

These web changes have passed the recorded browser walkthroughs, including mobile Chromium, desktop Chromium and iPhone-sized WebKit. They are not deployed yet.

### Native app

The Expo and React Native app includes the major clinic flows from the web client, native navigation, authentication against the shared clinic API, patient/visit workflows, exercises, finance/operations surfaces, preferences, and native platform behavior. Recent interaction work includes:

- Opposite-direction sign-in/sign-up transitions.
- Keyboard Next/Go handling for forms.
- Native swipe between the active tabs and segmented clinical sections.
- Glass-style animated bottom navigation and selected-tab movement.
- Animated patient filters.
- Exercise library grouped by body region, linked to the existing illustration and library.
- Shared Kinefold palette and a logo-led loading animation.

This work did not change the database schema.

### Team roles

Preset roles are implemented, including Administrator and Secretary, as well as the clinical roles documented by the app. Administrators can assign roles; junior clinicians can be granted exercise-prescribing permission. Arbitrary administrator-created roles and custom permission matrices are **not** implemented. Do not tell a clinic that feature is available.

## Integration status and boundaries

- **WhatsApp:** the Express/Twilio integration supports incoming callback verification, clinic sender mapping, patient consent and conversation eligibility, queued delivery and message status. Reminders depend on an approved WhatsApp sender and Meta-approved template configured with server-only Render environment variables. “Connected” and “automated” show configuration state and do not guarantee delivery. See `docs/INTEGRATIONS.md` and `docs/MESSAGES.md`. No credentials belong in this document.
- **Clinical AI:** the Gemini-backed clinical assistant is disabled in both the UI and API. The current documented provider terms and privacy constraints do not support the intended clinical workflow. Keep it disabled unless an appropriate provider plan and privacy/clinical review are completed.
- **Google Calendar:** OAuth is server-side and uses the existing Express integration. Calendar status, callback and deployment configuration are in `docs/CALENDAR.md`.
- **Super-admin:** no cross-clinic platform admin page is implemented. Exercise content changes are delivered through reviewed code changes. Do not claim there is a content review console.
- **Invitations:** practice admins create role invitations; invitees register/sign in themselves and accept using their invited address. The app does not issue temporary passwords. Reliable SMTP/onboarding recovery should be validated before broad clinic rollout.

## Android release status

File:

`C:\CS\physio-manager-clinic\artifacts\android\Kinefold-native.apk`

Version: `1.0.1`, version code `2`, package `com.kinefold.clinic`, Android `arm64-v8a`.

The signed APK passed the local Android package/signature verification, including the production app configuration and bundle inspection. SHA-256:

`2A5CF320BEEDF33E0375664B64E8644811AD73AEE4279EACCF0785659AC2E61D`

*(Rebuilt 30 December 2026 with organized SOAP Visit Note & Patient Intake forms, smooth Splash→My Day crossfade, Pochette-style custom animated dialogs app-wide, and body-map auto-snap circles + pop-in/delete animations. Previous hashes: `752EB82C...`, `A12B69D9...`, `EE9016F3...`, `3C0B0A9B...`, `18CE2F64...`, `7A8C0134...`.)*

It was installed over the earlier native client on the Galaxy A56 (USB serial recorded locally as `DEVICE_SERIAL`). The installer reported success and cold launch, and Android reported `com.kinefold.clinic/.MainActivity` in the foreground. The user should open the app and visually review the changed flows on the phone. Do not inspect real clinic records or capture a screenshot from the real phone.

Reinstall or update from Windows with Android SDK tools and USB debugging enabled:

```powershell
cd C:\CS\physio-manager-clinic\mobile
npm run install:android -- -Serial DEVICE_SERIAL
```

Build a later Android release:

```powershell
cd C:\CS\physio-manager-clinic\mobile
npm run release:android
npm run verify:android
```

Use the same protected signing key for updates. Never regenerate or expose signing credentials. A separate Play Store bundle and store submission are not the direct-install APK.

## Validation recorded

- Root test suite: 93/93 tests passed.
- Root lint and TypeScript checks passed.
- Web release build and local sandbox build passed.
- Browser walkthroughs passed on desktop/mobile Chromium and iPhone-sized WebKit, covering sign-in/up, keyboard navigation, patient filters, combined phone field, exercise region selection and an exercise video. Six additional mobile browser regression cases passed.
- Native unit tests: 16/16 passed (includes sliding-tab swipe edge handoff). Native TypeScript check passed (`tsc --noEmit`).
- **2026-12-30 post-1.0.1 SwipeTabPager deterministic lock + 4-view Figure fix:**
  - Fixed the "sometimes swipes page, sometimes swipes tab" race condition using Pochette's exact `MoneyExpenseTracker` pattern: `Home` (`mobile/src/Navigation.tsx`) sets `scrollEnabled={!activeOwnsSwipe}` on the outer `PagerView` whenever the active root tab mounts a `SwipeTabPager` (`Calendar`, `Patients`, `Visits`/`Inbox`, and `My Day` when the schedule toggle is visible; `More` keeps `scrollEnabled={true}`). `SwipeTabPager` (`mobile/src/SwipeTabPager.tsx`) is now a single unified `Animated` + `PanResponder` pager covering both pill bar and content body, clamping edge drags flush and calling `pager.stepPage(-1 | 1)` on outward edge flicks — zero competing nested `PagerView` race on Android.
  - Fixed `fillRule="evenodd"` on `frontBody`/`rearBody` `ink` paths (resolving the dark filled inner-thigh cutout bug on `Front`), matched `frontBody` and `rearBody` to identical scale (`0.592593`, `y = 23.7..337.0`), and replaced the old mismatched `Left`/`Right` side silhouette in both `mobile/src/Figure.tsx` and `src/components/Figure.jsx` with a clean, anatomically proportioned lateral profile matching `Front`/`Back` height, hairline strokes, haircut, and light/dark muscle panels (visually verified in light and dark mode via local Playwright render).
  - Upgraded `BodyEditor` (`mobile/src/Body.tsx`) to use tactile long-press (`220ms` + haptic `buzz()` + lifted halo ring + dashed live circle guide) for dragging/repositioning existing markers, radially sizing circles smoothly from touch center in any direction, and freehand drawing — hiding the original marker while dragging so no duplicate ghost stays behind, and leaving normal vertical scroll uninterrupted until long-press activates.
  - Smoothed splash-to-home entrance (`mobile/src/Navigation.tsx`, `mobile/src/LaunchSplash.tsx`, `mobile/App.tsx`): deferred neighbor tab mounting on cold start (`visited` starts with `[0]` only and warms Calendar 450ms later), added a 2-`requestAnimationFrame` layout settle gate before `LaunchSplash` starts dissolving (`340ms`), and animated the workspace entering underneath (`380ms` native-driver cubic-out fade + `translateY: 14 → 0` + `scale: 0.985 → 1`, respecting reduced motion) so My Day glides in instead of lagging or popping abruptly.
  - Added custom animated pop-up dialogs (`mobile/src/Dialog.tsx`, `DialogHost` mounted in `App.tsx`) ported from Pochette's `ConfirmDialog`/`AppDialog` (`180ms` cubic-out open `scale 0.94→1`, `150ms` cubic-in close `scale 1→0.94`, icon badge, Kinefold light/dark palette). Routed `confirm(...)`, `useGuard` (`Discard changes?`), and all `noticeAlert(...)` calls across the entire mobile app through `DialogHost` (0 native `Alert.alert` calls remaining).
  - Upgraded `BodyEditor` (`mobile/src/Body.tsx`) + `fitDrawnCircle` (`mobile/src/logic.ts`, unit-tested in `mobile/tests/native.test.mts`): in Circle mode, sketching a rough loop around an area automatically snaps to a fitted circle/ellipse on release (falling back cleanly to radial sizing on straight drags, or quick tap for a default circle); newly added markers pop in with a spring, and deleted markers play a `220ms` scale-out + fade-out + expanding soft ring ripple instead of disappearing abruptly.
  - Organized clinical forms for speed and retention without dropping any clinical fields: **Visit Note** (`mobile/src/Visits.tsx`) now uses a 3-tab `SwipeTabPager` (`Assess` | `Treat` | `Plan`) with optional imaging/pain-plan/measurements folded cleanly and auto-jumping to the tab with any validation error; **New / Edit Patient** (`mobile/src/Patients.tsx`) uses a 2-tab `SwipeTabPager` (`Details` | `Clinical`) for clinicians with a fast registration tab and folded medical background + goals on `Clinical` (receptionists see only `Details`).
  - Never capture screenshots or inspect real clinic records from the physical Galaxy A56. Rebuilt, signed (v2/v3), verified, installed, and cold-launched `artifacts/android/Kinefold-native.apk` (`1.0.1`, `arm64-v8a`, SHA-256 `2A5CF320BEEDF33E0375664B64E8644811AD73AEE4279EACCF0785659AC2E61D`) on Galaxy A56 (`DEVICE_SERIAL`).
- **2026-12-30 post-1.0.1 full-app SwipeTabPager consistency & LaunchSplash fixes:** Rolled out `mobile/src/SwipeTabPager.tsx` consistently across every tabbed view in the mobile app — **Visits** (`All notes` | `Missing` | `Drafts` | `Done`), **Patients** (`Current` | `Archived` and `Session history` | `Assessment & pain`), **My Day** (`My schedule` | `Clinic schedule`), **Calendar** (`Day` | `Week` | `Month`), **New appointment** (`Patient visit` | `Block time`), **Messages** (`All messages` | `Needs attention`), **Expenses** (`Paid` | `Recurring`), **Inventory item** (`Update stock` | `Item details`), **Add/Scheduled expense** (`Paid expense` | `Recurring` and `Record payment` | `Edit schedule`), **Reports** (`Day` | `Week` | `Month` | `Custom`), and read-only **Body chart** (`Front` | `Back` | `Left` | `Right`). Inactive pages isolate `FormFlow` (`FormContext.Provider value={null}`), disable pointer events/accessibility, and dismiss keyboard on switch; `Visits`/`Patients` `FlatList`s have `flex: 1` + `flexGrow: 1` and `InlineSwipeTabPager` has `minHeight: 280` for single-record swipe reliability. `LaunchSplash` (`<Mark flow />` + `inefold` reveal) now waits for `Outfit` fonts before mounting and stays visible until initial `/access` resolves (no Roboto flash, no second `<Loading />` screen). APK rebuild/reinstall pending to include all of these fixes.
- iOS Expo bundle/assets exported on Windows. This is not an iPhone device build. Apple signing and a Mac/Xcode are still required for a signed iOS app.
- Android 1.0.1 release was compiled, verified and launched on the physical Galaxy A56. Emulator views covered the changed authentication screens, form entry and patient filter. The isolated emulator paused during deeper follow-up runs, so don’t claim every recent native interaction passed a full emulator end-to-end flow.
- No real patient data was used for local test fixtures.
- Readiness endpoint had returned HTTP 200 earlier in the session, but recheck the current deployment before claiming it is healthy.
- `git diff --check` passed. Its output only showed Git LF/CRLF conversion notices.

## Known work and release gates

1. Have the user review the installed Android app, especially tab/section swipe behavior, navigation transitions, phone form flow, patient filters, exercise region grid, and keyboard movement.
2. If a defect appears, fix it in both the web and native clients when the behavior is shared. Add or update focused tests and rebuild Android before reinstalling.
3. Review the working tree and changes carefully. `git status --short` currently includes both web and mobile changes plus updated project documentation. Do not discard or overwrite user changes.
4. Deploy the web changes only through the established production release process after completing review. Confirm that the website and already installed native app use compatible API behavior. No database migration is currently required for this UI update.
5. Role authoring and custom permissions are a product gap. If asked to implement them, first design server-enforced permission storage, clinic ownership, validation and migration/testing. Hiding UI is insufficient.
6. Verify production Supabase Auth, Render environment, HTTPS, email delivery and account recovery with authorized staging access. No credentials belong in Git, logs or handoff docs.
7. Complete clinician review of clinical workflows and content before real customer rollout. Do not claim legal or clinical compliance without the appropriate independent review.
8. For iOS, build and test on a Mac with Apple credentials. The Windows iOS export only validates JavaScript and packaged assets.

## Safe next-session commands

From the repository root:

```powershell
npm test
npm run lint
npm run typecheck
npm run build:release
```

From `mobile\`:

```powershell
npm test
npm run check
npm run lint
npm run verify:android
```

Use synthetic fixture accounts only for local emulator or browser testing. Do not put fixture credentials in the handoff or chat. Don’t run production migrations, deploy, commit, or push unless the user asks.

## Session-specific working-tree inventory

At handoff time the working tree is intentionally uncommitted. Do not reset, clean, checkout over, or stage broadly without inspecting the user's intended state. These files were modified or newly created in the latest work:

- Project notes: `IMPLEMENTATION_PLAN.md`, `PROGRESS.md`, `README.md`, `docs/MOBILE.md`, `HANDOFF.md`, and this `AI_HANDOFF.md`.
- Build/release and test support: `scripts/sign-android.ps1`, `scripts/test-android.js`.
- Web clinic and navigation: `src/clinic/Team.jsx`, `src/clinic/calendar.css`, `src/clinic/patients.css`, `src/clinic/shell.css`, `src/clinic/useTabSwipe.js`, `src/main.jsx`.
- Web controls and shared clinical imagery: `src/components/BodyChart.jsx`, `src/components/Entry.css`, `src/components/ExerciseLibrary.jsx`, `src/components/Exercises.css`, `src/components/PhoneField.css`, `src/components/PhoneField.jsx`, `src/components/Select.jsx`, `src/components/SelectionMotion.css`, `src/components/SelectionMotion.jsx`, `src/components/SignIn.jsx`, newly created `src/components/Figure.jsx`, `src/lib/exercise-regions.js`, and `src/platform/keyboard.js`.
- New native app tree: `mobile/` (Expo config and package lock, `App.tsx`, navigation, screens for practice, appointments, patients, visits, exercises, inbox, finance and operations, shared controls, native tests, scripts, and Android build configuration). See `mobile/src/`, `mobile/scripts/`, and `mobile/tests/`. `mobile/android/` and dependencies are generated or installed working files. Do not replace them without inspecting the release scripts and current build state.

The signed distribution APK is at `artifacts/android/Kinefold-native.apk`. Synthetic emulator screenshots and temporary fixture state are under `artifacts/mobile-qa/`; fixture credentials are deliberately excluded from this file. Do not use synthetic artifacts as customer records or deploy them.

## Known bugs and unverified behavior

- No confirmed blocking defect remains in the tested web release or the native release build.
- The latest isolated Android emulator became unresponsive during deeper runs. It showed the recent sign-in/sign-up screens, keyboard entry and patient-filter screen, but this is not a complete native end-to-end recheck. The actual phone has 1.0.1 installed and open; have the user check the requested interactions directly and capture only non-sensitive feedback.
- Root tests, lint, type check and web build passed before the last Android build. Native tests, type check, lint and Android package verification passed. Do not repeat long release compilation without a code change. Run focused regressions first if code changes.
- Web matching changes are in the local working tree and have browser coverage, but are not deployed. The current Android APK and web server should be checked for compatible API versions before deployment.
- There is no arbitrary custom-role editor. Existing preset roles and the junior prescribing grant are the current supported model.
- The clinical Gemini assistant remains disabled. WhatsApp delivery requires real server-side Twilio/Meta configuration and approved templates. A configured sender indicator does not prove message delivery.
- iOS device build, signing and physical-device verification remain blocked on a Mac/Xcode and Apple signing. The successful Windows iOS export is only a JavaScript/assets export.
- Account recovery/onboarding, mail delivery, staging isolation and operational release checks still require appropriate external provider configuration and real clinic review before commercial rollout.

## Exact continuation checklist

1. Confirm this is still `C:\CS\physio-manager-clinic`; leave `C:\CS\PhysioManager` untouched.
2. Read this file and `PROGRESS.md`. Check `git status --short` and preserve all existing work.
3. Ask the user to review Kinefold 1.0.1 already on the phone. If they report a bug, reproduce using synthetic records or a blank state, then fix both native and web clients where the behavior is shared.
4. Run targeted tests for changed behavior, then the root and mobile checks listed above. Rebuild/sign/install Android only after a native change. Verify a later APK and preserve signing continuity.
5. If the user wants the website updated, review the web diff, build/test it, then prepare the requested deployment. Do not claim the local web UI is live until it has actually been deployed and health-checked.
6. Keep team permissions server enforced. If custom roles are requested, implement and test the database/API authorization model before presenting role controls.
7. Append actual results and any new known issue to `PROGRESS.md` and maintain this `AI_HANDOFF.md` whenever implementation status changes. Keep credentials, patient names, access tokens and fixture passwords out of both documents.
8. Do not commit, push, deploy, apply production schema, or change provider accounts unless the user explicitly requests that action.

The web startup fix retains a single K through module loading. The delayed-entry test passed on four browser profiles. See tests/flows/boot.spec.js.
