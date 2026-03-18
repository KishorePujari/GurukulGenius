# UI Alignment Notes

This document captures how the product specs should align with the current web implementation.

It exists to reduce mismatch between:
- future specs
- Codex implementation
- current shell/styles reality

It should be read together with:
- UI implementation guide
- UI token reference
- shell contract
- runtime theming contract

---

# 1. Current Implementation Reality

The current web implementation already has:
- shell-driven navigation
- role-aware nav gating
- mobile bottom nav
- Classic / Wow modes
- Light / Dark themes
- institution-aware branding
- Guru/bot shell integration

This means future work should extend the current architecture rather than replacing it abruptly. 

---

# 2. Key Compatibility Requirements

Codex implementations must preserve:
- `gg_ui_mode`
- `gg_theme_mode`
- `gg_institution_branding`
- shell-based nav rendering
- institution branding contract
- mode/theme attribute-based styling

---

# 3. Page Build Rules

When implementing a page:
- mount inside shared shell
- consume existing token system
- respect role nav gates
- test both company and institution branding contexts
- test desktop and mobile shell behavior

---

# 4. Visual Consistency Requirements

All new pages/components should be checked in:
- Classic + Light
- Classic + Dark
- Wow + Light
- Wow + Dark

Also validate:
- collapsed sidebar
- expanded sidebar
- mobile bottom nav
- demo mode banner interactions where relevant

---

# 5. Migration Guidance

If future design system changes are needed:
- introduce them through shell.js and styles.css carefully
- avoid per-page drift
- preserve current runtime contract until a coordinated migration is planned

---

# 6. Suggested Next Alignment Files

To go even further, future implementation can benefit from:
- page contract templates
- component usage examples
- shell-aware frontend starter patterns