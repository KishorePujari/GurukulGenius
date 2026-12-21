# Gurukul Genius for iOS

Open GurukulGenius.xcodeproj in Xcode. The shared GurukulGenius scheme
targets iPhone and iPad on iOS 15+. Allow Swift Package Manager to fetch
FirebaseCore and FirebaseMessaging. The app loads the hosted web UI.
It does not bundle the web folder.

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
