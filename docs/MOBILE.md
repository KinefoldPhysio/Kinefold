# Mobile installation and verification

For the React Native app, follow [Native installation and verification](../mobile/README.md). The instructions below cover the earlier Capacitor app.

## Capacitor client

Kinefold uses Capacitor 8 with the same clinical screens as the browser. Native code handles keyboard adjustments, status bars, protected credential storage, Back, haptics, provider sign-in in the system browser and sharing. The original application identifiers and deployments stay separate. A phone needs the new Express service to reach a hosted workspace. The hosted sign-in service by itself cannot open patient records.

## Try the local practice on an Android phone

All preview information must be fictional. These flows use Android's [USB port forwarding](https://developer.android.com/develop/ui/views/layout/webapps/access-local-server) and the loopback server on this computer. No public URL, Wi-Fi listener, Supabase or provider account is needed.

1. In the clinic project, run `npm run local` if the preview at http://127.0.0.1:5187 is not already open. Keep it running. Create a synthetic account.
2. Install Android SDK Platform Tools. Connect one unlocked Android phone via a data cable. [Enable USB debugging](https://developer.android.com/tools/adb#Enabling), allow this trusted computer and keep it connected. Never authorize someone else's workstation.
3. In a second terminal in this project choose one of the commands below. The app option requires a built preview APK. The browser option has no APK requirement.
4. Sign in with the same synthetic account. If disconnected, reconnect the cable and run `npm run phone:connect`. Retry in the existing screen.
5. When done, sign out, run `npm run phone:disconnect`, unplug the device, disable USB debugging and remove the preview when no longer needed. Forwarding exposes the local test service to apps on that device while connected. Do not use this setup with clinical data or production credentials.

| Command | Result |
| --- | --- |
| `npm run phone:android` | Open the local preview in the Android browser. Choose the browser if Android asks. |
| `npm run phone:app` | Install or update **Kinefold Preview** and open it. Updates restart the preview app. |
| `npm run phone:connect` | Reconnect port 5187 without relaunching. |
| `npm run phone:disconnect` | Remove just this matching port mapping. |

The helper uses the SDK from ANDROID_HOME, ANDROID_SDK_ROOT, the usual per-user SDK location or PATH. It requires a single authorized USB device. It leaves an unrelated port forwarding rule untouched. Kinefold Preview has its own identifier ending in `.preview` and is signed for local development. It packages its interface locally with native debugging disabled. Only the synthetic preview targets HTTP loopback. Never upload this variant to a store or public download link.

### Build a new preview

After npm ci and Android toolchain setup, run these from the clinic root for a fresh APK or after a UI change. On macOS or Linux use `./android/gradlew`.

```powershell
npm run mobile:sync
npm run build:phone
& ./android/gradlew.bat -p android :app:assemblePreview
```

The APK is `android/app/build/outputs/apk/preview/app-preview.apk`. Re-run `npm run phone:app` to update it. The browser preview can be refreshed without reinstalling an APK. The isolated automated check `npm run test:usb -- emulator-5592 5147` uses an already booted PhysioQA emulator, this APK and `npm run build:sandbox`. It tests missing connectivity and connection to a disposable fixture on a separate server. It requires the emulator's reverse port 5187 to be free and never registers an account on the review server.

iPhone and iPad require an HTTPS hosted deployment for Safari on a different device, or a configured build with a Mac, Xcode and signing for the native app. The PC preview address points to the device itself when opened there. Do not forward the local clinic preview onto a public network.

## Run a configured build

1. Install Node 24 and the [Capacitor native toolchains](https://capacitorjs.com/docs/v8/getting-started/environment-setup). Use Android Studio with SDK 36 and its JDK 21, or macOS with Xcode and Swift Package Manager. Install dependencies with `npm ci`. Configure `ANDROID_HOME` and `JAVA_HOME` if using a terminal. Set SDK paths locally, never commit a developer path.
2. Configure the public settings from `.env.example` in `.env.local`. The origin in `VITE_API_URL` is the HTTPS origin of the new Express service without a trailing slash or `/api`. The two Supabase settings refer to the same new project as that service. Verify the new service and its database before trying the phone. Provider secrets, SQL passwords and patient exports belong off the device.
3. Run `npm run check:mobile` then `npm run mobile:sync`. Sync builds the web bundle, checks it for private configuration, copies it, updates both plugin lists and compares the assets. Sync alone is also available for packaging checks without a configured backend. An unconfigured bundle has no live sign-in.
4. For an interactive test with a selected device, use `npm run android` or `npm run ios`. For an IDE build use `npx cap open android` or `npx cap open ios` after sync. Select the intended device and account. Every change in client configuration requires a new build and sync.
5. Before distribution, reserve `app.physiomanager.clinic` or deliberately update it in both native shells and Capacitor. Replace version and build numbers. Regenerate launcher and launch assets after any brand change using `npm run mobile:icons`.

## Local Android check with no cloud connection

Only synthetic data may be entered. Use a fresh disposable AVD named `PhysioQA`. The QA variant has its own ID ending in `.qa` and only this variant loads the web page itself from the development machine. The test starts an ephemeral SQL sandbox on port 5189. It never needs a Supabase or Google key. A development WebView can be inspected via ADB. Keep the emulator local to a trusted workstation and never distribute its APK.

Example on Windows, from the clinic project root, with an unused pair of emulator ports and a newly created emulator in Android Studio Device Manager. If you created the emulator in a project-local AVD directory, set `ANDROID_AVD_HOME` to it first.

```powershell
npm run build:sandbox
npm run mobile:sync
$env:ANDROID_ADB_SERVER_PORT = "5147"
$env:ADB_SERVER_SOCKET = "tcp:127.0.0.1:5147"
$adb = Join-Path $env:ANDROID_HOME "platform-tools/adb.exe"
$emu = Join-Path $env:ANDROID_HOME "emulator/emulator.exe"
& $adb -P 5147 start-server
Start-Process -FilePath $emu -WindowStyle Hidden -ArgumentList "-avd","PhysioQA","-port","5592","-no-window","-no-snapshot","-no-audio","-no-metrics"
& ./android/gradlew.bat -p android :app:assembleQa :app:assembleQaAndroidTest
& $adb -P 5147 -s emulator-5592 emu avd name
& $adb -P 5147 -s emulator-5592 shell getprop sys.boot_completed
```

Wait for `PhysioQA` and `1`. Use `npm run test:android -- emulator-5592 5147`. The test verifies the emulator before installing the QA variant, sets up a single reverse tunnel, drives the actual app WebView, removes the tunnels, stops the QA activity, and closes the local server. The native policy test APK is a separate test. When finished, close **only the disposable emulator** with `& $adb -P 5147 -s emulator-5592 emu kill` after confirming the name. Stop the dedicated server using `& $adb -P 5147 kill-server` if nothing else uses that port.

For manual testing on that same isolated emulator, run `npm run local:device` in a separate terminal with the QA APK installed, create the tunnel using `& $adb -P 5147 -s emulator-5592 reverse --no-rebind tcp:5189 tcp:5189`, and open Kinefold QA. Create a synthetic account. Records disappear when this server stops. Remove the tunnel with `& $adb -P 5147 -s emulator-5592 reverse --remove tcp:5189`.

Run the policy test after installing the QA application on the disposable emulator and before closing it. Confirm again that the serial belongs to PhysioQA.

```powershell
& $adb -P 5147 -s emulator-5592 install -r android/app/build/outputs/apk/androidTest/qa/app-qa-androidTest.apk
& $adb -P 5147 -s emulator-5592 shell am instrument -w app.physiomanager.clinic.qa.test/androidx.test.runner.AndroidJUnitRunner
```

## Release checks

- Android targets API 36 with minimum API 24. Use the **release** variant, a private signing key maintained outside this repository, and a signed app bundle. Check the merged manifest and installed build. The ordinary app disallows cleartext, disables WebView debugging and limits its file provider to temporary exports. The [backup rules](https://developer.android.com/identity/data/autobackup) exclude app data from cloud backup and transfer. The main activity requests [screen capture protection](https://developer.android.com/security/fraud-prevention/activities). Verify behavior on the actual manufacturer and OS.
- iOS targets iOS 15 or later. Choose the developer team in Xcode, check the bundle ID, archive, validate and use TestFlight. Confirm the [privacy manifest](https://capacitorjs.com/docs/v8/ios/privacy-manifest) including [file timestamp access](https://capacitorjs.com/docs/v8/apis/filesystem), all plugin manifests and store declarations. A [background cover](https://developer.apple.com/library/archive/qa/qa1838/_index.html) shields the app switcher preview. iOS can still allow foreground screenshots.
- Validate fresh install, upgrade, password recovery codes, sign-out, account switching, lock and resume, revoked access, CORS for `https://localhost` and `capacitor://localhost`, and Google OAuth returning through the system browser. Use synthetic records. Check small phones, a tablet, both themes, text enlargement, large keyboards, insets, rotation, haptics, [system bars](https://capacitorjs.com/docs/v8/apis/system-bars), long clinical notes, Back on dialogs, report sharing, offline/reconnect and interrupted saves.
- Share files only with authorized recipients. Copies retained by other applications are outside this application's control. Never enter real patient information until the clinic has approved its hosting, backup, device management, retention and sharing procedures.

## Printing on a device

The print actions hand an isolated document to the [Capacitor Printer plugin](https://capgo.app/docs/plugins/printer/) under MPL-2.0. The clinical WebView is never passed to the print service. The plugin uses a print-specific WebView on Android and the system [HTML print formatter](https://developer.apple.com/documentation/uikit/uimarkuptextprintformatter) on iOS. Select a trusted destination and review the preview. No automatic submission or remote printing service is configured. A successful handoff says nothing about whether a printer produced a page.

The emulator flow opens and cancels all three system print dialogs. Use a signed iOS build and physical Android devices to check long plans, the illustrated positions and pagination, paper sizes, non-Latin text and offline printers. Include the plugin license and source link from [the upstream project](https://github.com/Cap-go/capacitor-printer) with release notices.

