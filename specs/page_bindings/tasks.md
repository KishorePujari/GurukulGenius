# Tasks Workspace — Page Bindings

## Capability
TASKS

---

## Page: Tasks Workspace

route: /tasks

view_feature: tasks.view

navigation:
- workspace: Tasks
- label: Tasks

actions:
- open_task → tasks.view → show
- update_task_status → tasks.update → hide
- create_manual_task → tasks.create → hide
- open_ai_tasks → tasks.view → show

roles:
- all authenticated roles → scoped
- COMPANY_CEO → full
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- PRINCIPAL → full
- TEACHER → partial
- PARENT → limited if parent tasks are enabled
- STUDENT → limited if student tasks are enabled

mobile:
- visible: true
- bottom_candidate: true for all roles
- more_group: none

demo:
- visible: true
- interactive: true
- write_blocked: true
- message_on_write: "Demo mode: task changes are not saved."

guru:
- "Show my pending tasks"
- "What needs approval today?"
- "Show AI suggested tasks"

data_scope:
- institution: required
- campus: role-dependent
- personal_scope: yes

---

## Page: My Tasks

route: /tasks/my

view_feature: tasks.view

navigation:
- appears_in_sidebar: false
- contextual_page: true

actions:
- mark_in_progress → tasks.update → hide
- mark_completed → tasks.update → hide
- add_comment → tasks.update → hide
- open_related_entity → tasks.view → show

roles:
- all authenticated roles → scoped to own tasks

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show my high-priority tasks"
- "Which tasks are overdue?"

---

## Page: Team Tasks

route: /tasks/team

view_feature: tasks.team.view

navigation:
- group: Tasks
- label: Team Tasks

actions:
- assign_task → tasks.assign → hide
- reassign_task → tasks.assign → hide
- update_status → tasks.update → hide
- bulk_complete → tasks.manage → hide

roles:
- COMPANY_CEO → full
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- PRINCIPAL → partial
- HR_ADMIN → partial
- FINANCE → partial
- TEACHER → none unless team lead behavior enabled

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show team tasks"
- "Which team tasks are blocked?"

---

## Page: AI Suggested Tasks

route: /tasks/ai

view_feature: tasks.ai.view

navigation:
- group: Tasks
- label: AI Suggested Tasks

actions:
- accept_suggested_task → tasks.create → hide
- dismiss_suggestion → tasks.update → hide
- open_related_ai_reason → tasks.ai.view → show

roles:
- COMPANY_CEO → full
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- PRINCIPAL → partial
- TEACHER → partial
- FINANCE → partial
- HR_ADMIN → partial

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show AI suggested actions"
- "Why was this task recommended?"

---

## Page: Task Detail

route: /tasks/:id

view_feature: tasks.view

navigation:
- appears_in_sidebar: false
- contextual_page: true

actions:
- update_status → tasks.update → hide
- assign_user → tasks.assign → hide
- add_note → tasks.update → hide
- link_related_entity → tasks.manage → hide

roles:
- task owner / assigned users → partial
- admins/managers → scoped full
- unrelated users → none

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Explain this task"
- "What is blocking this task?"

---

## Page: Task Settings

route: /tasks/settings

view_feature: tasks.settings

navigation:
- group: Settings
- label: Task Settings
- type: settings

actions:
- update_task_categories → tasks.settings → hide
- update_task_rules → tasks.settings → hide
- update_ai_task_rules → tasks.settings → hide

roles:
- COMPANY_CEO → full
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- others → none

demo:
- visible: limited
- interactive: false
- write_blocked: true

guru:
- "Explain task settings"
- "How are AI tasks created?"

---

## Page: Task Reports

route: /tasks/reports

view_feature: tasks.report

navigation:
- group: Reports
- label: Task Reports

actions:
- export_report → tasks.export → hide
- view_overdue_report → tasks.report → show
- view_completion_report → tasks.report → show

roles:
- COMPANY_CEO → full
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- PRINCIPAL → partial
- HR_ADMIN → partial
- FINANCE → partial

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show overdue tasks report"
- "Which department has most pending tasks?"