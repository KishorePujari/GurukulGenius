# Notifications UI Behavior

## Phase 45: Device health and sync status

In the mobile Sync Center, check notifications, power saving, background
activity (iOS Background App Refresh), Android Data Saver and muted alert
categories. Autostart is a manual check on Xiaomi devices, not a detected
permission. Review settings is optional; never change settings automatically.
Check again or return from Settings to refresh. A reachable service does
not guarantee delivery or a scheduled upload.

Show pending uploads, reviews, last sync and local expiry only for authorized
modules of the active school and profile. Highlight pending saves within
24 hours of expiry. If school access cannot be verified during an outage,
only show device checks and connection guidance, not school data.

## Android phone settings

After unlocking and returning from system settings, check app notifications,
muted categories (Android 8+), Data Saver and reported background restrictions
(Android 9+). Show a dismissible reminder, not an automatic permission dialog.
Review explains the effect before asking for notifications on Android 13+
or opening the relevant settings. Not now hides it until the next app open.
Do not change user preferences or request location at startup.

After two minutes of pending work, offer troubleshooting without claiming a
manufacturer setting is disabled. Xiaomi devices can open the autostart list;
unsupported shortcuts fall back to app details. Android controls upload timing.

## Private draft expiry

For pending mobile homework and communication saves, show a warning in
Sync Center during the last 24 hours of the seven-day window. Request a
generic device-local reminder without sending draft content to the server.
Respect notification settings. A successful save or discard cancels it.

---

# List Behavior

- unread highlighted
- priority badges
- grouping by type

---

# Interaction

- click to open
- swipe to mark read (mobile)
- bulk actions

---

# Visual Rules

- red → critical
- orange → action required
- neutral → info

---

# UX Rules

- no clutter
- clear importance
- fast access
