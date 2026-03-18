# Mobile Bottom Navigation

This document formalizes the shell-managed mobile bottom navigation.

The goal is to keep mobile navigation:
- role-aware
- simple
- thumb-friendly
- consistent with the shared shell

The current implementation already renders a role-aware mobile bottom nav through the shell. This spec formalizes how future work should align with it. :contentReference[oaicite:9]{index=9}

---

# 1. Purpose

Bottom nav is the primary mobile navigation rail for fast access to:
- Dashboard
- Tasks / key action
- Notifications
- Guru
- More

It should reduce dependence on a desktop-style sidebar on mobile.

---

# 2. Ownership

The mobile bottom nav is owned by the shared shell.

Pages should:
- respect its space
- avoid overlapping it
- avoid redefining it

---

# 3. Role Awareness

Bottom nav items must be role-specific.

Examples:
- teacher: Dashboard, Take Attendance, Notifications, Guru, More
- parent: Dashboard, Attendance, Notifications, Guru, More
- security: Dashboard, Check-in, Notifications, Guru, More

These rules should stay aligned with:
- role_sidebars.md
- mobile_navigation_rules.md
- shell central config

---

# 4. Layout Rules

- max 5 primary items
- icon + short label
- clear active state
- tap target must remain comfortable on small screens
- support badge counts where needed

---

# 5. Badge Rules

Use badges for actionable states, not vanity counts.

Good examples:
- pending pickup requests
- unread critical notifications
- pending tasks
- fee due count for finance role

Avoid showing noisy counts with little action value.

---

# 6. More Entry

The fifth item should commonly be “More” when role needs exceed 4 fixed slots.

The More entry should open:
- grouped drawer
- bottom sheet
- role-specific secondary navigation

---

# 7. Safe Area Rules

All mobile pages must:
- account for bottom nav height
- preserve readable spacing above nav
- avoid covering essential CTAs with nav

---

# 8. Non-Negotiable Rules

- bottom nav stays shell-owned
- pages do not create their own competing bottom nav
- role-aware tab sets must remain centralized
- labels must stay readable
- active state must be obvious