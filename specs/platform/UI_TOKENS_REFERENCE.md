# UI Tokens Reference (Current Web Implementation)

Purpose: compact token dictionary for AI agents.  
Source of truth: `/Users/kp020987/Documents/Gurukul Genius/web/styles.css` + runtime overrides in `/Users/kp020987/Documents/Gurukul Genius/web/shell.js`.

## 1) Base Tokens (`:root`)
| Token | Meaning | Typical Use |
|---|---|---|
| `--bg-a`, `--bg-b`, `--bg-c` | page background gradient stops | app/page background |
| `--surface` | translucent surface color | glass layers/cards |
| `--panel` | light panel gradient | forms/panels |
| `--text` | primary text color | headings/body |
| `--muted` | secondary text | hints/meta |
| `--line` | default border color | inputs/cards/table lines |
| `--brand`, `--brand-2` | base brand blues | buttons/highlights |
| `--focus-ring` | focus halo color | focused inputs/buttons |

## 2) Icon + Interaction Tokens
| Token | Meaning |
|---|---|
| `--gg-icon-default` | default icon color |
| `--gg-icon-muted` | muted icon/sub-label color |
| `--gg-icon-border` | icon button border |
| `--gg-icon-bg` | icon button bg |
| `--gg-icon-hover-bg` | icon button hover bg |
| `--gg-icon-active` | icon active foreground |
| `--gg-icon-active-bg` | icon active background |
| `--gg-icon-active-border` | icon active border |
| `--gg-icon-sub-dot` | submenu dot/accent |

## 3) Branding Tokens (Institution-Aware)
| Token | Meaning |
|---|---|
| `--gg-brand-primary` | primary brand color |
| `--gg-brand-secondary` | secondary brand color |
| `--gg-brand-accent` | accent/deeper brand tone |
| `--gg-brand-primary-rgb` | RGB tuple for alpha gradients |
| `--gg-brand-secondary-rgb` | RGB tuple for alpha gradients |
| `--gg-brand-accent-rgb` | RGB tuple for alpha gradients |

Runtime source:
- `localStorage.gg_institution_branding`
- Applied in `applyBranding()` in `shell.js`.

Rule:
- Company roles use default GG branding.
- Institution roles can receive institution logo/name/colors.

## 4) Layout Tokens
| Token | Meaning |
|---|---|
| `--gg-sidebar-collapsed-width` | sidebar collapsed rail width |

Current defaults:
- Classic mode default is `76px`.
- Wow/Neo mode sets `84px` for safer neomorphic spacing.

## 5) Classic/Wow Mode Mapping
- UI label `Classic` = internal `data-ui-mode="accessible"`.
- UI label `Wow` = internal `data-ui-mode="neo"`.

Storage key:
- `gg_ui_mode` (`accessible` or `neo`).

## 6) Theme Mapping
- `data-theme="light"` / `data-theme="dark"`.

Storage key:
- `gg_theme_mode` (`light` or `dark`).

## 7) Wow/Neo Tokens (`data-ui-mode='neo'`)
| Token | Meaning |
|---|---|
| `--neo-bg-a`, `--neo-bg-b` | page background gradient stops |
| `--neo-surface`, `--neo-surface-soft` | card/control surface gradients |
| `--neo-line` | border color in wow mode |
| `--neo-shadow-dark`, `--neo-shadow-mid`, `--neo-shadow-light` | outer depth stack |
| `--neo-inset-dark`, `--neo-inset-light` | pressed/input inset depth |
| `--neo-accent` | active/selected wow accent |
| `--neo-accent-soft`, `--neo-accent-glow` | active-state background/glow |
| `--neo-text`, `--neo-text-muted` | text hierarchy in wow mode |
| `--neo-radius-lg`, `--neo-radius-md` | larger rounded geometry |

## 8) Dark + Wow Premium Tokens
Only when both are active: `data-ui-mode='neo'` + `data-theme='dark'`.

| Token | Meaning |
|---|---|
| `--neo-glow-blue` | active blue glow |
| `--neo-glow-green` | success glow |
| `--neo-glow-violet` | bot/accent glow |

## 9) Accessibility/Classic Overrides
Classic mode intentionally flattens depth:
- reduced shadows
- stronger contrast
- clear blue active fills
- fewer decorative glows

Key overrides target:
- `dash-main`, `dash-sidebar`, `dash-card`, `kpi-card`, `table-wrap`, `dash-top-strip`, `dashboard-tabbar`, icon buttons, pills.

## 10) Runtime Styling Contract (Agents)
Do:
- change theme/style via body attributes (`data-theme`, `data-ui-mode`)
- use brand tokens above; do not hardcode colors in module pages
- keep mode logic centralized in `shell.js` and token implementation in `styles.css`

Don’t:
- rename/remove storage keys: `gg_ui_mode`, `gg_theme_mode`, `gg_institution_branding`
- bypass `applyBranding()` for institution-specific colors/logo
- add per-page independent theme systems

## 11) Quick Sanity Matrix
Validate after UI edits:
1. Classic + Light
2. Classic + Dark
3. Wow + Light
4. Wow + Dark

And in each:
- collapsed sidebar icons centered, no clipping
- top action icons centered
- institution branding applied only for institution roles
- mobile bottom nav still readable

