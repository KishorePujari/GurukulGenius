# Gurukul Genius Android App

Native Android shell app (Kotlin + WebView) for Gurukul Genius web UI.

## What is included
- Complete Android Studio project structure
- WebView app with pull-to-refresh
- Loading progress indicator
- Back navigation support
- Unlock-gated prompt bridge with a shared JavaScript adapter
- Environment-based web URL via Gradle property
- Biometric unlock gate (`BiometricPrompt`)
- Push notification plumbing (FCM service + channel + token bridge)
- Push tap context handoff back into the web shell (deep-link + thread context)
- Bundled offline web assets (`android_asset/web`) synced automatically from `/web` at build time

## App package
- `com.evervictus.gurukulgenius`

## Configure target web URL
By default app opens:
- Debug: `http://localhost:8080/index.html` intercepted from the APK. Sync pending work before moving from the old file origin.
- Release: configure matching HTTPS gateway and index URL via the pilot build. Run `npm --prefix api ci --include=dev` from the repository root first.

You can override at build time:
```bash
./gradlew assembleDebug -PWEB_BASE_URL="http://10.0.2.2:5500/dashboard.html"
```

Backend API root (provided by the native gateway command) defaults to:
- `http://10.0.2.2:3000`

Override API root:
```bash
./gradlew assembleDebug -PAPI_ROOT="http://10.0.2.2:3000"
```

In Android Studio:
- Open `android` folder as project
- In Gradle settings, pass `WEB_BASE_URL` as a Gradle property if needed

## Run (Android Studio)
1. Open `/Users/kp020987/Documents/Gurukul Genius/android` in Android Studio.
2. Let Gradle sync and download dependencies.
3. Start emulator/device.
4. Run `app` configuration.

## Notes
- For emulator to access local machine server, use `10.0.2.2`.
- `INTERNET` permission is already added.
- Cleartext traffic for localhost/10.0.2.2 is enabled in `network_security_config.xml` for local development.
- For FCM in real devices, add `google-services.json` under `android/app/`.

## JS bridge (available in WebView as `window.GGNative`)
- `GGNative.getPushToken()`
- `GGNative.sessionGateway()`
- `GGNative.getPendingNotificationOpen()`
- `GGNative.clearPendingNotificationOpen()`
- Device unlock is native, not a JavaScript-controlled option.

## Notification behavior
- Push payloads can include:
  - `deep_link`
  - `threadId`
  - `messageId`
  - `notificationCode`
  - `threadType`
- Android routes Homework, Circular, and Notice Board pushes into dedicated notification channels.
- When a user taps a push notification, the native layer stores the open-context and passes it into the web shell so unread counts can be refreshed and the related communication thread can be marked read.
