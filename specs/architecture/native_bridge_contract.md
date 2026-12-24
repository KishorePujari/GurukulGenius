# Native Bridge Contract

## Phase 91: mobile gateway

Deploy the matching hosted assets before the new shells. The shared adapter in
`web/config.js` detects GGAndroidShell/91 or the iOS ggHttp handler. Earlier
shells retain the previous credential flow until upgraded. Browser sessions do
not use the bridge. A native channel failure never retries a protected call
through browser fetch.

The transport accepts a UUID, a relative /v1/ path, an allowed HTTP method,
optional JSON body, session reference and optional row/app version headers.
The app supplies the gateway origin. Never accept arbitrary destinations,
cookies, user-supplied bearer headers or redirects. Login returns a one-use
ticket consumed by save. Read and refresh return a local reference, not an
HTTP credential. Only native code converts the reference into bearer or JSON
credentials for the active session. Never put credentials in query strings.
Native upload handoff checks the current institution and profile. Server RBAC,
tenant checks, validation and deduplication remain mandatory on every request.

Responses are correlated by UUID. Binary data uses base64, event streams use
chunks and support cancellation. Non-stream responses are limited to 16 MiB
and JSON uploads to 12 MiB. Public unauthenticated endpoints remain browser
requests. The UI still handles password/OTP entry, authorized response data,
push registration and trip grants. Protect the shared script origin: trusted
scripts can perform operations as the signed-in user, even without reading
the session secrets.

Release gate: exercise sign-in, renewal during foreground/background races,
profile switch, attachments, inbox and trip streams, offline queue recovery,
forced password change and logout on physical Android and iOS. Confirm that
rejected destinations and stale requests do not reach a second tenant.

## Mobile Sync Center

The unlocked, trusted sync_center.html page uses the existing session bridge.
deviceHealth returns platform, alerts, background, lowPower and Android
dataSaver/autostartGuide flags. deviceSettings accepts only alerts or
background, plus data or autostart on Android. No URL, identifier, token
or draft content is needed. Results stay local. The connection check uses
the configured gateway GET /v1/health without credentials, not a sync write.

Phase 46 also permits read-only deviceHealth on the unlocked dashboard.
It includes maker group, OS major/API level, numeric build, camera and
biometric availability. No permission prompts or settings actions are
allowed from the dashboard. Opt-in reporting uses the regional session API.

Phase 49 adds the read-only compatibility command on trusted unlocked pages.
Only platform, maker group, Android API level or iOS major version (os), and
numeric build are returned. The runtime matches these locally against the
authenticated profile's restrictions, independently of reporting consent.
These values are not proof of identity or permission.

This document defines the contract between the Gurukul Genius web runtime and the native client shells.

Supported shells:
- Android WebView shell
- iOS WKWebView shell
- Windows desktop shell
- macOS desktop shell

The bridge exists so the web app can safely use native capabilities without duplicating platform-specific business logic.

The bridge must be:
- stable
- versioned
- permission-aware
- platform-agnostic from the web app perspective
- safe to extend over time

---

# 1. Purpose

The native bridge allows the web runtime to access native/device features such as:

- QR scanning
- camera capture
- file selection
- push token registration
- biometric authentication
- local storage helpers
- connectivity state
- device info
- file download/open
- local notifications

The web runtime should call one shared bridge API.
Each platform shell is responsible for implementing that API.

---

# 2. Design Principles

## 2.1 Web-first interface
The web app should call a single bridge namespace.

Example concept:
- `window.GGNativeBridge`

The web app must not contain platform-specific branching everywhere.

## 2.2 Capability-based design
Each native feature should be exposed as a named capability.

## 2.3 Safe failure
If a capability is unavailable, the bridge must return a structured unsupported response instead of crashing.

## 2.4 Async-first
All bridge calls should be asynchronous from the web runtime perspective.

## 2.5 Permission-aware
The bridge must not silently assume permission exists.
Permission state must be checked or requested through clear flows.

---

# 3. Bridge Namespace

Recommended global object:

`window.GGNativeBridge`

Recommended method groups:
- system
- device
- auth
- files
- camera
- scanner
- notifications
- storage
- network
- app

Example conceptual usage:
- `GGNativeBridge.scanner.scanQr()`
- `GGNativeBridge.files.pickFile()`
- `GGNativeBridge.notifications.registerPushToken()`

---

# 4. Standard Response Envelope

Every bridge call should return a structured response.

Suggested response shape:

```json
{
  "success": true,
  "code": "OK",
  "message": "",
  "data": {},
  "meta": {
    "bridge_version": "1.0.0",
    "platform": "android"
  }
}
```
Failure example:

{
  "success": false,
  "code": "UNSUPPORTED",
  "message": "QR scanning is not available on this device.",
  "data": null,
  "meta": {
    "bridge_version": "1.0.0",
    "platform": "web"
  }
}

Rules:

always include success

always include code

use human-readable message

use data for payload

include bridge/platform metadata where helpful

# 5. Capability Discovery

The web app should be able to detect which capabilities are available.

Recommended method:

GGNativeBridge.system.getCapabilities()

Suggested response data:

qr_scan

camera_capture

file_pick

push_registration

biometric_auth

local_notifications

file_download

secure_storage

network_status

This avoids guessing based on platform.

# 6. Bridge Versioning

Recommended method:

GGNativeBridge.system.getBridgeInfo()

Should return:

bridge version

shell version

platform

OS version

supported capabilities

Rules:

breaking changes must increment bridge version

web runtime should handle missing methods gracefully

shell and web runtime compatibility rules should be documented in client runtime policy

# 7. System Methods
## 7.1 getBridgeInfo

Purpose:
Return bridge and shell details.

## 7.2 getCapabilities

Purpose:
Return supported features.

## 7.3 getPlatform

Purpose:
Return one of:

android

ios

windows

macos

web

## 7.4 getAppVersion

Purpose:
Return shell version.

7.5 getRuntimeConfig

Purpose:
Return shell-level config if needed.

# 8. Device Methods
8.1 getDeviceInfo

Should return:

device type

OS

OS version

manufacturer/model where appropriate

app version

locale

timezone

Use cases:

support

analytics

debugging

feature behavior

8.2 getSafeAreaInsets

Useful for mobile layout adjustments if needed.

# 9. Auth / Security Methods
## 9.1 biometricAvailable

Return whether biometrics are supported.

## 9.2 biometricAuthenticate

Purpose:
Prompt user for biometric verification.

Use cases:

re-entry unlock

sensitive action confirm

secure access flow

Rules:

native shell handles actual secure prompt

web runtime receives only result, not biometric data

## 9.3 secureStoreSet

Purpose:
Store sensitive app-side values securely when truly needed.

## 9.4 secureStoreGet

Purpose:
Retrieve secure values.

## 9.5 secureStoreDelete

Purpose:
Delete stored item.

Rules:

avoid storing unnecessary secrets

use platform secure storage

keep keys namespaced

# 10. Scanner Methods
## 10.1 scanQr

Purpose:
Open native QR scanner and return scanned result.

Use cases:

visitor check-in

student pickup

store distribution

attendance QR flows

library issue/return

Suggested response data:

raw_value

format

scanned_at

Rules:

support cancellation cleanly

return user cancellation as non-crash structured response

# 11. Camera Methods
## 11.1 capturePhoto

Purpose:
Open native camera and return captured media reference.

Use cases:

expense bill upload

staff/student document capture

incident evidence

visitor photo

store delivery proof

## 11.2 choosePhotoFromGallery

Purpose:
Open image picker.

Rules:

return file metadata

avoid huge payload directly in response if better as file handle/path abstraction

# 12. File Methods
## 12.1 pickFile

Purpose:
Open native file picker.

Use cases:

upload documents

import sheets/files

attach reports/evidence

Suggested input options:

accepted types

multiple select allowed

max size guidance

## 12.2 downloadFile

Purpose:
Download a file from provided URL or tokenized backend path.

## 12.3 openFile

Purpose:
Open a downloaded/local file using platform viewer.

## 12.4 shareFile

Purpose:
Optional future support for sharing exported reports.

Rules:

respect permissions and sandbox limitations

provide clear user feedback on failure

# 13. Notification Methods
## 13.1 registerPushToken

Purpose:
Register device for push notifications.

Should return:

token

provider type

platform

## 13.2 getPushPermissionStatus

Return current push permission state.

## 13.3 requestPushPermission

Prompt if required by platform.

## 13.4 showLocalNotification

Purpose:
Show local notification if needed.

Use cases:

queued offline sync completion

local reminders

foreground alerts where appropriate

# 14. Network Methods
## 14.1 getConnectivityStatus

Return:

online/offline

network type if available

## 14.2 subscribeConnectivityChanges

Optional shell event mechanism for connectivity updates.

Use cases:

offline banners

sync retry

safe action queueing

# 15. Storage Methods

These are for non-sensitive local app support, not primary business persistence.

15.1 setLocalValue
15.2 getLocalValue
15.3 removeLocalValue

Use cases:

lightweight app preferences

cached client runtime flags

temporary demo/session helpers

Rules:

do not store regulated or highly sensitive data here unless protected

business records should use the proper offline strategy, not random local keys

# 16. App Methods
16.1 openExternalUrl

Purpose:
Open a safe external browser when required.

Examples:

support pages

payment gateway pages if needed

policy pages

Rules:

validate safe domains where appropriate

do not silently navigate away from app

16.2 reloadApp

Purpose:
Reload runtime safely.

16.3 clearRuntimeCache

Purpose:
Clear shell/runtime cache when troubleshooting or after forced refresh.

16.4 closeKeyboard

Useful in selected mobile form flows.

# 17. Event Bridge

Besides request/response methods, the bridge may emit events.

Recommended event categories:

connectivity_changed

push_received_foreground

app_became_active

app_went_background

file_download_complete

shell_update_required

The web runtime should subscribe through a stable event API rather than direct platform callbacks.

# 18. Permission Model

Each capability that requires permission must define:

current permission state

request flow

denied behavior

permanently denied behavior

Common permission-requiring features:

camera

notifications

files in some contexts

biometrics

Rules:

web runtime should present user-friendly rationale before native permission request when needed

permission-denied response must be structured and actionable

# 19. Demo Mode Behavior

The bridge must remain functional in demo mode where safe.

Allowed in demo mode:

QR scan

file pick

camera capture

Guru support

local notifications if desired

Restricted or carefully handled in demo mode:

destructive secure storage changes if not needed

any action that would mutate shared demo server state via web runtime save flow

The bridge itself should not enforce demo business rules; business enforcement remains server/web-runtime driven.

# 20. Logging & Diagnostics

Bridge methods should support diagnostic logging for:

method called

success/failure

timing

platform

shell version

Do not log:

secrets

tokens

sensitive business data payloads

private documents or raw file content

# 21. Security Rules

no arbitrary code execution via bridge

no unrestricted file system exposure

no direct shell debug methods in production runtime

secure methods must validate inputs

sensitive storage must use native secure storage

external URL opening must be controlled

bridge surface area should stay minimal and explicit

# 22. Suggested Minimum Bridge for MVP

For initial release, implement at least:

system.getBridgeInfo

system.getCapabilities

device.getDeviceInfo

scanner.scanQr

files.pickFile

camera.capturePhoto

notifications.registerPushToken

notifications.getPushPermissionStatus

network.getConnectivityStatus

app.openExternalUrl

Optional for MVP:

biometricAuthenticate

local notifications

secureStore* helpers

shareFile

# 23. Platform Notes
Android

Must support:

WebView JS bridge

QR/camera/file

FCM token registration

iOS

Must support:

WKWebView message bridge

QR/camera/file

APNS permission and token registration

Windows/macOS

Tauri bridge should expose equivalent methods where supported.
Where not supported, return structured UNSUPPORTED.

# 24. Acceptance Criteria

The native bridge contract is complete when:

a shared bridge namespace is available to the web runtime

capabilities can be discovered dynamically

all bridge methods return structured responses

QR, file, camera, and push registration work on supported shells

unsupported features fail gracefully

permission-gated features behave correctly

bridge usage is platform-agnostic from page/module code

security boundaries are respected
