# Shell Contract

This document defines the shared shell contract for Gurukul Genius pages.

It formalizes how pages should integrate with the current shell and navigation system.

This is important because the existing implementation already centralizes:
- navigation
- branding
- theme/mode toggles
- bot/Guru entry
- mobile bottom nav
- sidebar behavior

Pages should extend the shell, not duplicate it. :contentReference[oaicite:7]{index=7}

---

# 1. Shared Shell Responsibilities

The shell is responsible for:
- top strip / top bar
- sidebar
- mobile bottom nav
- profile/context area
- mode/theme toggles
- bot/Guru launcher
- role-aware navigation
- institution/company branding

Pages should be responsible for:
- page content
- page-level filters
- page-level actions
- module-specific drawers/modals/panels

---

# 2. Mounting Contract

Pages should use the shell mounting contract instead of rebuilding shell markup independently.

The current implementation already expects shell-driven mounting patterns. Keep future pages aligned with that pattern. :contentReference[oaicite:8]{index=8}

---

# 3. Navigation Source of Truth

Navigation is currently defined centrally in shell/navigation logic, including:
- top-level group headings
- role filtering
- mobile tab mapping

Rules:
- do not duplicate role gating in every page HTML
- do not hand-build a different sidebar per page
- new nav items should be introduced through centralized shell config

---

# 4. Branding Contract

The shell owns:
- institution/company brand text
- sidebar logo
- branding variables application

Page code must not:
- hardcode logo swaps
- hardcode institution name in shell area
- bypass shell branding updates

---

# 5. Sidebar States

The shell supports:
- expanded sidebar
- collapsed rail

Pages must remain usable in both states.

Rules:
- content layout must tolerate collapsed sidebar
- no page-specific assumptions about label width
- tooltips and icon-only interaction should remain intact

---

# 6. Bot / Guru Contract

Guru/bot UX is globally reused in the shell.

Rules:
- pages may open or interact with Guru contextually
- pages should not create unrelated assistant launchers unless they clearly integrate with the main Guru model
- Guru CTA patterns should remain visually consistent with shell experience

---

# 7. Mobile Shell Contract

On small screens:
- bottom nav is shell-driven
- content must leave bottom safe area/padding
- module pages must not cover or conflict with mobile nav

---

# 8. Non-Negotiable Rules

- do not duplicate sidebar/top actions markup per page
- do not bypass centralized role filtering
- do not create independent theme/branding systems
- design all module pages as shell-hosted content