# Design Tokens v1

## 1. Color System
- `--bg-page`: `#F3F4FB`
- `--bg-surface`: `#FFFFFF`
- `--bg-surface-alt`: `#F8FAFF`
- `--brand-primary`: `#2E6BFF`
- `--brand-secondary`: `#19B8A6`
- `--ink-900`: `#0F172A`
- `--ink-700`: `#334155`
- `--ink-500`: `#64748B`
- `--line-default`: `#E5EAF3`
- `--success`: `#22C55E`
- `--warning`: `#F59E0B`
- `--danger`: `#EF4444`
- `--info`: `#3B82F6`

## 2. Typography
- Primary font: `Plus Jakarta Sans`
- Numeric/KPI font: `Manrope`
- Size scale:
  - `--fs-12`, `--fs-14`, `--fs-16`, `--fs-18`, `--fs-20`, `--fs-24`, `--fs-32`
- Weight scale:
  - `--fw-500`, `--fw-600`, `--fw-700`

## 3. Spacing and Radius
- Spacing: `4, 8, 12, 16, 20, 24, 32`
- Radius:
  - `--radius-sm`: `8px`
  - `--radius-md`: `12px`
  - `--radius-lg`: `16px`
  - `--radius-xl`: `20px`
  - `--radius-pill`: `999px`

## 4. Elevation
- `--shadow-sm`: subtle card shadow
- `--shadow-md`: hover card shadow
- `--shadow-lg`: modal/flyout shadow

## 5. Layout Constants
- Left rail width: `76px` (icon mode) / `236px` (expanded)
- Content max width: `1440px`
- Card grid gap: `16px`
- Header height: `64px`

## 6. Component Tokens
- KPI card min height: `112px`
- Entity card min height: `168px`
- Table row height: `44px`
- Input height: `40px`
- Primary button height: `40px`
- Chip height: `24px`

## 7. Motion
- Base transition: `180ms ease-out`
- Hover raise: `translateY(-2px)` + `shadow-md`
- Drawer/modal open: `220ms ease`

## 8. Accessibility Constraints
- Minimum contrast: WCAG AA for text and UI controls.
- Minimum touch target: `44x44`.
- Focus style: 2px visible outline using `--brand-primary`.
