# Gurukul Genius for iOS

Open GurukulGenius.xcodeproj in Xcode. The shared GurukulGenius scheme
targets iPhone and iPad on iOS 15+. Allow Swift Package Manager to fetch
FirebaseCore and FirebaseMessaging. The app loads the hosted web UI.
It does not bundle the full web folder. The build packages reviewed scripts and styles
for the offline reader. Release validation compares them byte-for-byte against
the same checkout. Never substitute remotely downloaded code for this fallback.

## Release safeguards

Deploy the hosted UI from `npm --prefix api run release:pack`, not a raw checkout
or the simulator server. [The production asset list](../shared/release-web.txt)
excludes developer logins, demo credentials and access debugging. The iOS bundle
check cannot verify what a remote server actually serves.

Use a lowercase public HTTPS origin without a port, path or trailing slash.
Non-Debug builds require production APNs settings and reject DEBUG compilation
conditions. After Copy Bundle Resources, [the release check](check-release.sh)
rejects unexpected files and known development credential markers. Review new
SDK resources before explicitly allowing them. Clean Build Folder if stale files
remain. The pilot scripts repeat the check on the archive and exported app.

To check a completed app from the repository root:

```sh
/bin/sh ios/check-release.sh "/path/to/GurukulGenius.app" "$PILOT_ORIGIN"
```

This verifies the bundle and configured gateway, not signing, APNs registration
or device delivery. Run the signed pilot checks before distribution.

## Run in Simulator

From the repository root, with API dependencies installed and the database
configured, run these in separate terminals:

```sh
npm --prefix api run dev
```

```sh
node ios/dev-server.cjs
```

Open ios/GurukulGenius.xcodeproj, select GurukulGenius and an iPhone
simulator, then Run. Debug uses http://localhost:8080. The loopback server
serves web/ and forwards /v1 and /uploads to the API at 127.0.0.1:3000.
Do not use this development server in production.

## Devices and distribution

- In Signing & Capabilities choose your Apple developer team. The default
  bundle identifier is com.evervictus.gurukulgenius. Enable Push Notifications
  on the App ID. Background processing and remote notifications are declared
  in GurukulGenius/Info.plist; the delegate registers the processing job.
- Set GG_WEB_ORIGIN in the target build settings to the HTTPS gateway origin
  serving both the web UI and /v1, without a path, query or credentials.
  Set it for Debug on physical devices. Release builds require this value.
- For push, register the same iOS bundle ID in Firebase, place the downloaded
  GoogleService-Info.plist in ios/ beside the project (not in Git or Copy
  Bundle Resources), and configure the APNs key in Firebase. The build phase
  checks the bundle ID and copies the file. Without it push is disabled,
  but background sync still registers. Clean Build Folder if removing it.
- Before distribution supply approved App Store icon assets, verify signing,
  test APNs on a device and follow specs/architecture/offline_sync_strategy.md
  for the reconnect test. iOS controls when background processing runs.
