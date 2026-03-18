# UI Implementation Agent Guide (Current Code)

Purpose: quick reference for AI agents working on current web UI implementation.

Primary source files:
- `/Users/kp020987/Documents/Gurukul Genius/web/shell.js`
- `/Users/kp020987/Documents/Gurukul Genius/web/styles.css`

## 1. Active UI Modes
- `Classic` = internal `data-ui-mode="accessible"`
- `Wow` = internal `data-ui-mode="neo"`
- Theme modes: `data-theme="light"` or `data-theme="dark"`

Storage keys:
- `gg_ui_mode` -> `accessible | neo`
- `gg_theme_mode` -> `light | dark`

Runtime toggles (top-right):
- Style button label toggles between `Wow` and `Classic`
- Theme button label toggles between `Dark` and `Light`

## 2. Mode Behavior Summary
- `accessible` (Classic):
  - flatter surfaces
  - higher contrast
  - lower shadow depth
  - blue accent states
- `neo` (Wow):
  - neomorphic surfaces
  - soft depth shadows
  - rounded controls
  - stronger gradient background
- `neo + dark`:
  - extra “Dark Neo Premium” overrides (glow/shadow layer)

## 3. Branding + Institution Customization
Branding source:
- local storage key: `gg_institution_branding`

Branding variables applied at runtime:
- `--gg-brand-primary`
- `--gg-brand-secondary`
- `--gg-brand-accent`
- `--gg-brand-primary-rgb`
- `--gg-brand-secondary-rgb`
- `--gg-brand-accent-rgb`

Brand/logo behavior:
- Company roles use Gurukul Genius default brand + logo.
- Institution roles use institution branding (name/logo/colors) if present.
- Sidebar logo element: `#sidebarLogoImg`
- Sidebar brand text: `#sidebarBrandName`

## 4. Navigation Model (Current)
Navigation is fully defined in `web/shell.js` via `NAV_ITEMS`.

Top-level group headings currently:
- `Platform Settings`
- `Operations`
- `Settings`
- `Insights`
- `My Space`

Role filtering:
- applied by `ROLE_NAV_KEYS`
- class-based gates still apply (`company-admin-only`, `admin-access-only`, etc.)

## 5. Mobile Navigation (Current)
- Mobile bottom nav is rendered by shell (`#mobileBottomNav`)
- Role-aware tabs via `MOBILE_PROFILE_TABS`
- Actions include route tabs + `guru` + `more`
- On mobile, bottom nav is shown and content gets extra bottom padding.

## 6. Sidebar States
Shared sidebar model:
- collapsed rail (icon-only)
- expanded (labels visible)

Collapsed behavior:
- hides group headings
- hides labels/carets
- keeps icon-only buttons with tooltips
- compact spacing rules are centralized in `styles.css`

## 7. Bot UX (Current)
- Nudge banner exists in shell (`#botNudge`)
- CTA text pattern: `Need help? Try GURU Assistant` with `Guru` action button
- Bot launcher/panel are globally reused across pages.

## 8. Shared Shell Contract
Pages using shell should rely on:
- `window.GGShell.mountPage(...)`
- shell for top strip, sidebar, bot, profile/context, theme/mode toggles

Avoid duplicating:
- top actions markup
- sidebar markup
- role gating in page HTML when shell already controls it

## 9. Agent Do/Don’t
Do:
- keep changes centralized in `shell.js` + `styles.css` when possible
- preserve `data-ui-mode` and `data-theme` compatibility
- use brand CSS variables instead of hardcoded colors
- test all 4 combinations:
  - Classic + Light
  - Classic + Dark
  - Wow + Light
  - Wow + Dark

Don’t:
- rename storage keys without migration (`gg_ui_mode`, `gg_theme_mode`, `gg_institution_branding`)
- hardcode institution logo/color in module pages
- bypass role filtering in shell

## 10. Quick Validation Checklist
- Toggle `Wow/Classic` works and persists after refresh.
- Toggle `Light/Dark` works and persists after refresh.
- Sidebar collapsed icons are centered and not clipped.
- Mobile bottom nav visible on small screens; desktop unaffected.
- Company role vs institution role branding switches correctly.

