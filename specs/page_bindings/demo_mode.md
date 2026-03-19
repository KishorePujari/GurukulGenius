# Demo Mode Module — Page Bindings

## Capability
DEMO_MODE

---

## Page: Demo Role Selector

route: /demo

view_feature: demo.view

navigation:
- appears_in_sidebar: false
- entry_point: login_screen
- label: Try Demo

actions:
- choose_demo_role → demo.view → show
- start_demo → demo.view → show
- contact_sales → demo.view → show

roles:
- unauthenticated users → full
- authenticated users → optional access from profile/help only

mobile:
- visible: false in standard nav
- entry_via_login_or_help: true

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "What demo roles are available?"
- "Show teacher demo"

---

## Page: Demo Entry / Loading

route: /demo/loading

view_feature: demo.view

navigation:
- appears_in_sidebar: false
- contextual_page: true

actions:
- continue_to_demo → demo.view → show
- cancel_demo → demo.view → show

roles:
- demo users only

purpose:
- bootstrap demo tenant
- assign demo role context
- initialize demo-safe banner and restrictions

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "What will this demo show me?"

---

## Page: Demo Conversion Prompt

route: /demo/convert

view_feature: demo.view

navigation:
- appears_in_sidebar: false
- contextual_page: true

actions:
- create_my_school → demo.convert → show
- contact_sales → demo.convert → show
- continue_exploring → demo.view → show

roles:
- demo users only

triggers:
- blocked save
- restricted screen access
- sufficient engagement milestone

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "How do I get full access?"
- "Contact sales"

---

## Page: Demo Help Overlay Hub

route: /demo/help

view_feature: demo.view

navigation:
- appears_in_sidebar: false
- contextual_page: true

actions:
- show_role_tour → demo.view → show
- open_feature_tour → demo.view → show
- dismiss_hint → demo.view → show

roles:
- demo users only

purpose:
- central helper for demo guidance
- explain blocked saves, limited scope, and next steps

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show me around the demo"
- "What can I try next?"

---

## Page: Demo Management (Internal)

route: /demo/admin

view_feature: demo.manage

navigation:
- group: Support
- label: Demo Management

actions:
- reset_demo_data → demo.manage → hide
- update_demo_prompts → demo.manage → hide
- toggle_demo_role_visibility → demo.manage → hide

roles:
- COMPANY_CEO → full
- COMPANY_ASSOCIATE → full
- SUPER_ADMIN → optional internal access
- others → none

demo:
- visible: false to public demo users
- interactive: false
- write_blocked: true

guru:
- "Show demo analytics"
- "Reset demo environment"

---

## Page: Demo Analytics

route: /demo/reports

view_feature: demo.report

navigation:
- group: Reports
- label: Demo Analytics

actions:
- export_report → demo.export → hide
- view_role_conversion → demo.report → show
- view_dropoff_points → demo.report → show

roles:
- COMPANY_CEO → full
- COMPANY_ASSOCIATE → full
- others → none

demo:
- visible: false to public demo users
- interactive: false
- write_blocked: true

guru:
- "Show demo conversions"
- "Which role demo performs best?"