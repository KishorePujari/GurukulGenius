# Design Tokens

This document formalizes the UI token system for Gurukul Genius.

It should stay aligned with the current token reference and act as the future-facing design-token spec.

This file does not replace the current implementation token source.
It standardizes how Codex and future UI work should consume tokens.

---

# 1. Token Philosophy

All UI styling should prefer tokens over hardcoded values.

Tokens should define:
- color
- text hierarchy
- borders
- surfaces
- icon behavior
- spacing-critical layout variables
- mode-specific overrides
- branding-aware accents

---

# 2. Base Tokens

Core tokens currently include categories such as:
- page backgrounds
- surfaces
- panels
- text
- muted text
- lines/borders
- brand colors
- focus ring

These are already present in the current implementation reference and should remain the source-backed contract for shared page styling. :contentReference[oaicite:4]{index=4}

---

# 3. Interaction Tokens

Icon and interaction state tokens currently cover:
- default icon
- muted icon
- border
- bg
- hover bg
- active fg
- active bg
- active border
- submenu accent/dot

These should be used for:
- sidebar items
- icon buttons
- quick actions
- tab icons
- header actions

Do not invent separate icon-color systems per module. :contentReference[oaicite:5]{index=5}

---

# 4. Branding Tokens

Brand-aware tokens:
- `--gg-brand-primary`
- `--gg-brand-secondary`
- `--gg-brand-accent`
- RGB variants

Rules:
- use these in gradients, chips, highlights, active cards, and selected states
- do not hardcode institution colors in module CSS
- company/institution branding logic must remain runtime-driven

---

# 5. Layout Tokens

At least one current layout token is explicitly important:
- `--gg-sidebar-collapsed-width`

Rules:
- shell and sidebar spacing must remain consistent with this contract
- Wow mode may require safer spacing than Classic
- components must respect shared shell geometry instead of assuming static widths

---

# 6. Wow / Neo Tokens

Wow mode introduces:
- background gradients
- surface gradients
- wow borders
- multi-layer shadows
- inset depth
- accent glow
- text hierarchy
- larger radii

These are not decorative extras only.
They are part of the current premium UI identity and should be preserved. :contentReference[oaicite:6]{index=6}

---

# 7. Dark + Wow Premium Tokens

When both dark theme and neo mode are active, premium glow tokens apply.

Use cases:
- active controls
- Guru emphasis
- success emphasis
- selected cards/panels

Do not overuse these glows outside intended premium moments.

---

# 8. Token Usage Rules

Do:
- use body attributes for mode/theme selection
- use shared token names
- keep mode implementation centralized
- validate all 4 mode/theme combinations

Do not:
- create per-module token systems
- rename runtime tokens casually
- bypass shell branding logic
- hardcode colors on pages that should be institution-aware

---

# 9. Suggested Future Token Categories

To improve maintainability, future token grouping may include:
- semantic colors
- chart tokens
- status colors
- elevation levels
- radius scale
- spacing scale
- animation timing tokens

These should still map back to the current implementation direction.