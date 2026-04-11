# Runtime Theming Contract

This document formalizes the current runtime theming and UI mode behavior for Gurukul Genius.

It must stay aligned with the current shell implementation and styling tokens.

This contract exists to ensure all future UI implementation remains compatible with:
- shared shell
- existing mode toggles
- institution branding
- light/dark themes
- Classic/Wow rendering behavior

---

# 1. Supported Runtime Modes

The UI currently supports two style modes:

- Classic
- Wow

Internal mapping:
- Classic = `data-ui-mode="accessible"`
- Wow = `data-ui-mode="neo"`

Theme modes:
- `data-theme="light"`
- `data-theme="dark"`

These are runtime-controlled and persist across refresh through storage. Do not redesign this mechanism casually. The current implementation already uses these attributes and storage keys. 

---

# 2. Persistence Keys

Current storage keys:
- `gg_ui_mode`
- `gg_theme_mode`
- `gg_institution_branding`

Rules:
- do not rename these keys without migration support
- page-level modules must not create competing theme storage systems
- branding must continue to be applied through shared shell/runtime logic

---

# 3. Branding Rules

Branding is institution-aware.

Runtime variables:
- `--gg-brand-primary`
- `--gg-brand-secondary`
- `--gg-brand-accent`
- `--gg-brand-primary-rgb`
- `--gg-brand-secondary-rgb`
- `--gg-brand-accent-rgb`

Rules:
- company roles use Gurukul Genius default branding
- institution roles may use institution branding if available
- page-level implementations must consume these variables instead of hardcoding colors

---

# 4. Mode Intent

## Classic
Intent:
- flatter
- clearer
- higher contrast
- more accessible
- reduced decorative depth

## Wow
Intent:
- neomorphic
- premium
- softer depth
- stronger atmospheric surfaces
- richer visual identity

## Wow + Dark
Intent:
- premium dark neo mode
- enhanced glow/depth treatment
- stronger accent atmosphere

These intent differences must be preserved in future UI updates. 

---

# 5. Page Implementation Rules

Pages must:
- rely on shell-managed attributes for mode and theme
- use shared CSS variables
- avoid independent per-page theme logic
- avoid bypassing institution branding application
- avoid browser-native date/month popup visual dependence in critical header controls where popup is not themeable; prefer themed shell controls
- keep semantic status components (Present/Absent/Late/Leave/Marked chips, attendance legend cells) visually distinct and readable in all 4 mode/theme combinations; generic utility styles (for example shared pill styles) must not override semantic status colors

Pages must not:
- hardcode colors
- hardcode institution logo logic
- recreate shell toggles
- invent alternate mode names

---

# 6. Validation Matrix

Every meaningful UI change should be checked in all four combinations:
1. Classic + Light
2. Classic + Dark
3. Wow + Light
4. Wow + Dark

And also verify:
- institution branding
- company branding fallback
- desktop sidebar states
- mobile bottom nav readability
