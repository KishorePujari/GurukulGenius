# Client Runtime Architecture

This document defines the runtime architecture for Gurukul Genius client applications across:

- Web
- Android
- iOS
- Windows
- macOS

The goal is to support:

- one web-first application codebase
- native shells for mobile and desktop
- central routing and tenant resolution
- dynamic updates without frequent store releases
- hidden tenant URLs from end users
- offline support where practical
- native integrations where needed
- scalable multi-tenant deployment

This architecture is designed to minimize cost while preserving flexibility, branding control, and fast rollout.

---

# 1. Runtime Philosophy

Gurukul Genius should be built as a **web-first application platform** with **native shells** on mobile and desktop.

The shell is responsible for:
- secure app launch
- loading the web runtime
- managing device-specific integrations
- handling native capabilities
- enforcing app-level runtime rules

The web app is responsible for:
- business UI
- navigation
- module workflows
- dashboards
- forms
- most feature rendering
- API-driven behavior

This allows:
- one product experience
- low maintenance cost
- live feature rollout
- centralized branding and routing

---

# 2. Supported Client Types

## 2.1 Web Browser
Direct browser access for:
- desktop web
- mobile browser
- implementation/admin/testing flows

## 2.2 Android App
Native shell using:
- Android WebView
- native bridge
- push support
- file/camera access
- QR scan support
- optional biometric auth

## 2.3 iOS App
Native shell using:
- WKWebView
- native bridge
- APNS integration
- file/camera access
- QR scan support
- optional biometric auth

## 2.4 Windows App
Recommended shell:
- Tauri

Why:
- lighter than Electron
- smaller install size
- uses system webview
- good fit for web-first app strategy

## 2.5 macOS App
Recommended shell:
- Tauri

Why:
- matches Windows strategy
- small footprint
- secure runtime
- no need for separate heavy browser bundle

---

# 3. High-Level Runtime Architecture

## 3.1 Central Entry Point

All app clients should open through a central app entry endpoint.

Example:
- app.gurukulgenius.com

This central layer is responsible for:
- login bootstrapping
- tenant resolution
- app config resolution
- feature flag delivery
- version compatibility checks
- redirect instructions
- environment policy

## 3.2 Tenant App Endpoints

After central resolution, the runtime may load or switch to tenant-specific app endpoints.

Examples:
- school1.app.gurukulgenius.com
- school2.app.gurukulgenius.com

Tenant endpoints are responsible for:
- serving app UI/assets where applicable
- tenant APIs
- tenant branding
- tenant data scope

## 3.3 Client Runtime Shell

Each native shell must:
- start with a branded splash/loading layer
- connect to central runtime entry
- resolve tenant/app config
- load the tenant app internally
- hide raw URL/navigation chrome from users

---

# 4. Central Routing Strategy

## 4.1 Central Gateway Responsibilities

The central gateway should:
- authenticate user
- detect user profile(s)
- resolve institution/tenant mapping
- decide target server
- decide feature flags
- decide version gating rules
- decide maintenance or outage messaging

## 4.2 Example Central Response

The central runtime bootstrap response may include:
- tenant identifier
- target app server
- branding details
- enabled modules
- UI mode defaults
- minimum supported shell version
- latest shell version
- force update flag
- demo mode rules where relevant

## 4.3 Runtime Redirect Model

The user should not manually see or manage tenant URLs.

The shell should:
- receive target server from central runtime
- load internally
- maintain app feel without visible browser chrome

---

# 5. Hide URL / Browser Chrome Requirement

One of the platform goals is to avoid exposing raw URLs to end users.

## 5.1 Native Shell Rules
The native app must not show:
- browser address bar
- open browser tabs
- raw URL navigation controls

## 5.2 Link Handling Rules
The shell should intercept navigation and decide:
- allow in-app route
- open external safe link
- block unsupported navigation
- open file/document viewer

## 5.3 Branding Rule
The user should feel they are inside:
- Gurukul Genius
- or institution-branded app runtime

not inside a generic browser.

---

# 6. Update Strategy

## 6.1 Web UI Update Strategy
Most UI code should be served from the web runtime so that:
- HTML
- CSS
- JS
- dashboard behavior
- module changes

can be updated on the fly without store redeploy.

This is one of the main benefits of the web-first architecture.

## 6.2 Shell Update Strategy
Shell apps should change less frequently.

Shell updates are needed primarily for:
- native bridge changes
- permission changes
- new native integrations
- major security/runtime changes
- app store policy compliance changes

## 6.3 Runtime Version Check
At launch, shell should fetch runtime policy:
- min supported app version
- latest version
- force update flag
- maintenance mode flag

Possible outcomes:
- continue normally
- suggest update
- require update
- show maintenance message

## 6.4 Feature Rollout
Most feature rollout should be controlled by:
- server-side versioned assets
- feature flags
- tenant config
- user/role targeting

This avoids frequent shell releases.

---

# 7. Offline Support Strategy

## 7.1 Offline Philosophy
Offline support should be selective, not total.

The app should support:
- safe read-only caching where practical
- queueing of selected actions
- recovery after reconnect
- offline indicator state

## 7.2 Recommended Technology
For web runtime:
- Service Worker
- IndexedDB or equivalent client storage
- cached asset strategy

## 7.3 High-Priority Offline Scenarios
Recommended first offline candidates:
- attendance capture
- student basic list lookup
- selected parent/student summary screens
- library issue/return assist flows if needed
- limited dashboard snapshot
- draft notes / draft data entry

## 7.4 Sync Rules
When connectivity returns:
- show sync state
- upload queued actions
- handle conflict safely
- show success/failure summary if relevant

## 7.5 Offline Restrictions
Do not promise offline for:
- live payment flows
- real-time transport tracking
- heavy analytics requiring fresh data
- sensitive approvals without clear sync rules

---

# 8. Native Bridge Architecture

## 8.1 Purpose
Native bridge exposes shell/device capabilities to the web app.

## 8.2 Candidate Bridge Features
- QR scanner
- camera/photo capture
- file picker/upload
- push token registration
- biometric authentication
- device info
- local notifications
- download/open file support
- connectivity status
- secure local storage

## 8.3 Web Runtime Access Pattern
The web app should call a stable bridge API layer rather than platform-specific code directly.

Examples of capabilities:
- scan QR
- pick file
- get device info
- register push token
- request biometric auth

## 8.4 Rules
- bridge methods must be versioned/documented
- unsupported methods must fail gracefully
- bridge should not expose unsafe native access without permission checks

---

# 9. Push Notification Strategy

## 9.1 Mobile
Use:
- Firebase Cloud Messaging on Android
- APNS on iOS

## 9.2 Desktop
Push strategy may use:
- system notifications
- shell notification integration
- web push where supported and appropriate

## 9.3 Registration Flow
Shell registers device token and sends it to backend.
Backend maps token to:
- user
- role
- tenant
- device type
- app version

## 9.4 Notification Types
- general notifications
- task alerts
- attendance alerts
- fee reminders
- transport alerts
- SOS / critical alerts

---

# 10. Security Architecture

## 10.1 Session Security
All clients must use secure authentication/session handling.

Recommended:
- short-lived access token
- secure refresh handling
- server-side validation
- token renewal rules

## 10.2 Sensitive Data Handling
Shells must:
- avoid exposing tokens in insecure logs
- avoid raw local storage for sensitive secrets unless protected
- use secure storage for sensitive shell credentials where applicable

## 10.3 Tenant Isolation
Tenant routing must not allow cross-tenant leakage.
Client runtime must always respect:
- active institution
- active campus
- active role/profile

## 10.4 Device Security
Where needed:
- biometric unlock for re-entry
- app lock timeout
- secure storage usage
- jailbreak/root risk policy (future)

---

# 11. Demo Mode Support in Runtime

Demo mode should run using the same app shell and the same real screens.

The runtime must support:
- demo session or demo tenant bootstrapping
- demo role selection flow
- demo banner display
- demo write blocking
- demo-safe routing and analytics

Rules:
- no separate fake app pages
- use actual UI
- protect shared demo data

---

# 12. Branding Strategy Across Clients

The runtime should support:
- Gurukul Genius default branding
- institution-specific branding
- future white-label variants if desired

Branding elements may include:
- logo
- brand colors
- splash
- shell title
- accent color

Branding must remain runtime-driven, not hardcoded per shell build wherever possible.

---

# 13. Desktop Runtime Strategy

## 13.1 Why Desktop Shells
Desktop apps for Windows/macOS may be useful for:
- admin users
- office staff
- finance teams
- HR/admin operations
- kiosk or controlled environments

## 13.2 Recommended Choice
Use Tauri for:
- Windows
- macOS

Reasons:
- smaller install size
- lower memory footprint
- safer web-first strategy
- good fit with your “web app inside shell” approach

## 13.3 Desktop Rules
Desktop shells should:
- hide URL
- support file upload/download
- support notifications
- support app-level shortcuts where useful
- behave like focused business software, not a browser wrapper

---

# 14. Mobile Runtime Strategy

## 14.1 Android
Use Android WebView shell with:
- splash screen
- push support
- QR/camera integration
- bridge support
- offline-aware caching

## 14.2 iOS
Use WKWebView shell with:
- splash
- APNS
- file/camera support
- QR support
- runtime bridge
- app store compliance considerations

## 14.3 iOS App Store Consideration
Because Apple may reject “just a website” apps, mobile shells should include meaningful native value, such as:
- push notifications
- QR scanning
- camera/file support
- offline-aware behavior
- biometric access
- app-specific navigation and shell polish

---

# 15. Runtime Performance Guidelines

Clients should:
- keep boot path light
- lazy-load heavy modules
- cache shell config safely
- minimize unnecessary re-renders
- keep demo and dashboard load impressive

Priority pages:
- login
- demo entry
- dashboard
- attendance
- fees
- notifications
- Guru

These should feel especially responsive.

---

# 16. Logging and Diagnostics

The runtime should support:
- crash logging
- client-side error reporting
- performance event logging
- shell version tracking
- device/platform identification

Recommended to track:
- app version
- shell type
- device type
- OS version
- theme/mode
- tenant/institution context
- key errors

This helps with support and rollout control.

---

# 17. Future Scale Strategy

This architecture should be able to evolve into:
- CDN-served frontend assets
- multi-region app routing
- central auth + distributed tenant services
- staged feature rollout
- tenant-specific runtime configuration
- regional data/localization handling

---

# 18. Recommended Client Runtime States

At startup, the shell may move through these states:

1. Launch
2. Splash
3. Runtime config fetch
4. Auth / session resume
5. Tenant resolution
6. App load
7. Ready

Fallback states:
- offline
- maintenance
- force update
- demo mode
- auth failure

---

# 19. Non-Negotiable Rules

- one shared web-first app experience across platforms
- native shells must hide raw URL/browser chrome
- central gateway resolves tenant/server routing
- most feature updates must be server-driven, not app-store-driven
- shells must support native device features through bridge APIs
- offline support must be selective and safe
- demo mode must use real screens and protect data
- security, tenant isolation, and version enforcement must be built into runtime

