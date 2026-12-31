# Kinefold Project Handoff

Updated: 30 December 2026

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

`7A8C0134889BD82BDB1DFA765E4138459A8529C12F447B03CCF371F6E666FE6F`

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
- Native unit tests: 15/15 passed. Native TypeScript check and lint passed.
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

The web startup fix retains a single K through module loading. The delayed-entry test passed on four browser profiles. See tests/flows/boot.spec.js.
