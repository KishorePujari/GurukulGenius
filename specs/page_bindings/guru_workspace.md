# Guru Workspace — Page Bindings

## Capability
GURU

---

## Page: Guru Workspace

route: /guru

view_feature: guru.view

navigation:
- workspace: Guru
- label: Guru

actions:
- ask_query → guru.view → show
- run_action → guru.action → hide
- open_suggestion → guru.view → show

roles:
- all authenticated roles → scoped Guru experience
- demo users → demo Guru experience

mobile:
- visible: true
- bottom_candidate: true for all roles
- more_group: none

demo:
- visible: true
- interactive: true
- write_blocked: true for action requests

guru:
- self_referential_page: true

---

## Page: Guru Chat

route: /guru/chat

view_feature: guru.view

navigation:
- appears_in_sidebar: false
- contextual_page: true

actions:
- submit_query → guru.view → show
- run_recommended_action → guru.action → hide
- open_related_page → guru.view → show

roles:
- all authenticated roles → scoped

demo:
- visible: true
- interactive: true
- write_blocked: true on action execution
- message_on_write: "Demo mode: actions suggested by Guru are not executed."

supported_queries:
- role and page specific
- must remain tenant-scoped

---

## Page: Guru Suggestions

route: /guru/suggestions

view_feature: guru.view

navigation:
- group: Guru
- label: Suggested Prompts

actions:
- use_prompt → guru.view → show
- pin_prompt → guru.view → show
- hide_prompt → guru.view → show

roles:
- all authenticated roles → scoped

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Suggest what I can do next"
- "Show helpful shortcuts"

---

## Page: Guru Help / Context

route: /guru/help

view_feature: guru.view

navigation:
- appears_in_sidebar: false
- contextual_page: true

actions:
- open_screen_help → guru.view → show
- run_help_prompt → guru.view → show
- navigate_to_target → guru.view → show

roles:
- all authenticated roles → scoped

demo:
- visible: true
- interactive: true
- write_blocked: true

purpose:
- page-aware help
- onboarding help
- contextual suggestions

---

## Page: Guru Admin / Prompt Rules

route: /guru/admin

view_feature: guru.manage

navigation:
- group: Settings
- label: Guru Settings
- type: settings

actions:
- update_prompt_catalog → guru.manage → show
- update_role_prompt_rules → guru.manage → show
- update_demo_guru_prompts → guru.manage → show

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → partial if institution-level control allowed
- others → none

demo:
- visible: limited
- interactive: false
- write_blocked: true

guru:
- "Explain Guru settings"
- "How are suggested prompts configured?"