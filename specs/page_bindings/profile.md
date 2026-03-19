# Profile Workspace — Page Bindings

## Capability
PROFILE

---

## Page: Profile Workspace

route: /profile

view_feature: profile.view

navigation:
- workspace: Profile
- label: Profile

actions:
- edit_basic_profile → profile.update → hide
- switch_role → profile.switch → hide
- open_preferences → profile.preferences → show
- logout → profile.view → show

roles:
- all authenticated roles → full for self

mobile:
- visible: true
- bottom_candidate: false
- more_group: none

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show my profile"
- "Change my preferences"
- "Switch my role"

---

## Page: My Profile

route: /profile/me

view_feature: profile.view

navigation:
- appears_in_sidebar: false
- contextual_page: true

actions:
- edit_contact_info → profile.update → hide
- update_photo → profile.update → hide
- update_language → profile.preferences → hide

roles:
- all authenticated roles → self only

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show my account details"
- "Update my profile"

---

## Page: Role & Campus Switcher

route: /profile/context

view_feature: profile.switch

navigation:
- appears_in_sidebar: false
- contextual_page: true

actions:
- switch_role → profile.switch → show
- switch_campus → profile.switch → show
- set_default_context → profile.preferences → hide

roles:
- all users with multi-profile / multi-campus access → scoped
- single-context users → may not see page directly

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Switch to teacher role"
- "Change active campus"

---

## Page: Preferences

route: /profile/preferences

view_feature: profile.preferences

navigation:
- group: Settings
- label: My Preferences
- type: settings

actions:
- update_theme → profile.preferences → show
- update_ui_mode → profile.preferences → show
- update_notification_preferences → profile.preferences → show
- update_language → profile.preferences → show

roles:
- all authenticated roles → self only

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Change theme"
- "Update my notification preferences"

---

## Page: Security & Sessions

route: /profile/security

view_feature: profile.security

navigation:
- group: Settings
- label: Security
- type: settings

actions:
- change_password → profile.security → hide
- view_sessions → profile.security → show
- revoke_session → profile.security → hide
- enable_biometric_preference → profile.security → hide

roles:
- all authenticated roles → self only

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show my active sessions"
- "How do I change my password?"

---

## Page: Support & Feedback

route: /profile/support

view_feature: profile.view

navigation:
- group: Profile
- label: Support & Feedback

actions:
- submit_feedback → profile.feedback → hide
- report_issue → profile.feedback → hide
- contact_support → profile.view → show

roles:
- all authenticated roles → full

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "How do I get help?"
- "Report an issue"