# Kinefold for Android and iOS

The phone app uses Expo, React Native, TypeScript and the same Express API as the website. It runs alongside the existing Capacitor client. It has a separate application ID, so installing it keeps the older app and its login intact. Sign in again with your clinic account. The production client has no local practice database.

## Install a signed Android build

The ARM64 direct-install file is `artifacts/android/Kinefold-native.apk` in the project root. Only install a build you trust. Open that file on an ARM64 Android phone, or use USB with the Android SDK on this Windows computer. For USB, unlock the phone, enable USB debugging and accept the computer's prompt.

```powershell
cd C:\CS\physio-manager-clinic\mobile
npm run install:android
```

This verifies and installs the existing APK and opens Kinefold. Specify `npm run install:android -- -Serial DEVICE_SERIAL` for a particular device. The installer never uninstalls an existing app to work around a signing conflict. `npm run verify:android` only checks the file. Keep the signing key safe for subsequent updates. A direct-install APK is separate from a Play Store bundle.

## Build setup

Use Node 24, npm and the Android or iOS toolchain. Install both dependency trees from the repository root.

```sh
npm ci
cd mobile
npm ci
npm test
npm run check
npm run lint
```

The mobile project reads three public values through `app.config.js` from process variables, then the root `.env.production.local`, then root `.env.local`. Shell values take precedence. Use a dedicated staging environment for development. Changing the packaged environment requires rebuilding the binary.

| Setting | Value |
| --- | --- |
| VITE_API_URL | Full HTTPS origin of the existing Kinefold Express service without an API path |
| VITE_SUPABASE_URL | HTTPS Supabase Auth origin used by the same Express deployment |
| VITE_SUPABASE_PUBLISHABLE_KEY | Matching Supabase publishable key |

The server holds all database, AI, Google and messaging secrets. Never put those, a signing password or a database connection string into Expo configuration. Keep the root service at the schema release it already requires. No new migration is needed for the native client. Use test identities and a staging clinic for acceptance testing.

### Android

Set `ANDROID_HOME` and `JAVA_HOME` to the SDK and compatible JDK. The direct Android signing scripts use Build Tools 36.0.0, SDK platform tools and the existing Windows signing setup in `scripts/sign-android.ps1`. Run commands from `mobile`.

- `npm run android` compiles a development client with Metro for iteration.
- `npm run release:android` builds and signs an ARM64 standalone app. It needs the existing Windows user and private direct-install key. It does not create a replacement key. On another machine, `npm run release:android -- -Unsigned` produces an unsigned build for an authorized signing process.
- `npm run verify:android` verifies signatures, 16 KB alignment, the application ID, CPU architecture, release flags and embedded public deployment configuration.
- `npm run release:android -- -Install -Serial DEVICE_SERIAL` rebuilds, signs and opens the app. Use `npm run install:android` to skip compilation when a verified file is already available.

Keep customizations in Expo config and its plugin. The generated `mobile/android` tree can be regenerated when switching between production and emulator profiles. The build refuses to replace an unmarked project. The older root Android project is separate.

### iOS

On macOS with Xcode and CocoaPods installed, run `npm run ios` for the simulator. Use `npm run ios -- --device` for a development phone. For distribution, generate the iOS workspace with `npx expo prebuild --platform ios`, open the generated workspace, select the clinic's Apple team, confirm the bundle identifier `com.kinefold.clinic` is available, set the release build number and archive using Xcode. Check the deployment settings in the archived build before TestFlight. An iOS JavaScript export on Windows does not sign an IPA or verify native iOS behavior.

## Synthetic testing

`npm run test:server` starts the isolated loopback server with a disposable clinic and synthetic staff and patients. It writes temporary random logins only under ignored `artifacts/mobile-qa` while running. Type `stop` in that terminal to shut it down. Never point these scripts at a hosted database.

In another terminal with an isolated x86_64 Android emulator running, use `npm run release:android -- -QA` to create the separate `com.kinefold.clinic.qa` APK. QA uses loopback through ADB reverse. It never initializes hosted Supabase or a real messaging provider. Do not distribute it. The emulator driver defaults to port 5147 and emulator-5592. Set `KINEFOLD_ADB_PORT` and `KINEFOLD_AVD` to match a different isolated emulator.

```sh
node scripts/emulator.cjs install launch login:admin check:Calendar shot:my-day
node scripts/emulator.cjs left check:Week shot:calendar
node scripts/emulator.cjs launch login:desk check:Inbox absent:Visits
npm run test:handout
```

The driver only accepts an emulator. The handout smoke test creates a fictional visit, opens its private link in the native app, checks completion from the clinician side, withdraws the link, checks that the plan disappears, and removes the test visit. All screenshots must remain synthetic.

## How it fits together

- `App.tsx`, `src/auth.ts` and `src/vault.ts` handle account access, Supabase sessions, operating-system secure storage, foreground checks and optional device unlock.
- `src/Navigation.tsx` combines a native stack with a retained tab pager, a swipe-driven indicator, safe area spacing and haptics. Android Back and iOS edge gestures return to the previous screen. The fifth tab is a full More page. A receptionist gets Inbox in place of Visits.
- `src/ui.tsx`, `src/theme.tsx` and `src/palette.ts` share typography, color, motion, dark mode and reduced-motion behavior. Forms sit above the keyboard. New appointments and records are pushed screens.
- `src/data.tsx` scopes in-memory reads to membership and permission context. Express remains authoritative. A screen can keep previously loaded data while reconnecting. Changes require server confirmation. There is no persistent offline patient cache or silent offline submission queue. Finish an unsaved form before leaving the app for an extended period.
- The remaining screens use the clinical, scheduling, program and reporting logic under `../src/lib`. Google authorization and publisher video playback open in a browser. The patient can paste an issued private link under **Open my exercise plan**. Anyone with the link can open the prescribed plan until expiry or withdrawal. Only share it with the intended recipient after consent.

Before distribution verify hosted authentication, OTP mail templates, MFA, device unlocking, Google authorization, real provider approvals and any enabled messaging channel using consented test identities. Review privacy disclosures, device behavior, signing, store metadata and exercise content with the responsible clinician. Native delivery has no new paid service, billing flow or tracking SDK.

## Clinical controls and Android regression

See the [staff guide](../docs/CLINIC_GUIDE.md) for date, drawing and patient link instructions. The native calendar and the web selector share civil-date calculation, bounds and shortcuts. Test with the in-memory fixture from the synthetic testing section running and a 720 × 1600 QA Android emulator.

Run `node scripts/verify-calendar.cjs` in mobile. It checks a swipe in both directions inside the date dialog, the month and year controls and relative day selections. The underlying tab must stay in Day view. Then run `npm run test:handout` with the same fixture to verify patient checkmarks and revocation. Keep the fixture on loopback. Never point this harness at the hosted clinic.
