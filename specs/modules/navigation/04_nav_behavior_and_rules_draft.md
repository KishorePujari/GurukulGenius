# Navigation Behavior and Rules Draft

Status: **Draft**

Purpose: Capture behavior decisions before implementation.

---

## 1. Collapsed sidebar behavior

- Icon-only view
- Group headings hidden
- Tooltips from `title`/`aria-label`
- Dense spacing with minimum 44px touch target
- No label auto-expand on hover

Editable:
- [ ] Confirm collapsed width
- [ ] Confirm icon size and vertical gap

---

## 2. Expand/collapse behavior

- Parent with children toggles open/closed on click
- Child selection keeps parent expanded
- Nested parent uses same caret pattern
- Active route auto-expands parent chain

Editable:
- [ ] Confirm if only one sibling group should stay open at a time
- [ ] Confirm whether expanded state persists across refresh

---

## 3. Mobile/tablet behavior

- On mobile: menu in overlay mode
- Top strip actions should avoid text overflow
- Icon-only top actions for small widths
- Main menu structure remains same, only presentation changes

Editable:
- [ ] Confirm breakpoints
- [ ] Confirm where labels convert to icon-only

---

## 4. Role and capability gating

- Menu visibility must satisfy both:
  1. role visibility
  2. capability enabled
- If either fails: page entry hidden
- Permission-gated menu entries (implemented):
  - `Homework` menu (`homework_parent.html`) requires `homework.view`
  - `Manage Homework` menu (`manage_homework.html`) requires any of:
    - `homework.create`
    - `homework.evaluate`
    - `homework.manage`

Editable:
- [ ] Confirm whether hidden pages should also hard-redirect to dashboard

---

## 5. Documentation ownership

When navigation changes:

1. Update:
   - `01_main_menu_structure_draft.md`
   - `02_role_visibility_matrix_draft.md`
   - `03_page_to_menu_mapping_draft.md`
2. After approval, mirror into stable docs:
   - `overview.md`
   - `role_sidebars.md`
   - `grouping_rules.md`
   - `function_to_navigation_map.md`

Editable:
- [ ] Confirm this is the official workflow
