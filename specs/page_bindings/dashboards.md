# Dashboards Module — Page Bindings

## Capability
DASHBOARDS

---

## Page: Dashboard Workspace

route: /dashboard

view_feature: dashboards.view

navigation:
- workspace: Dashboard
- label: Dashboard

actions:
- switch_tab → dashboards.view → show
- refresh_widget → dashboards.view → show
- open_drilldown → dashboards.view → show

roles:
- all authenticated roles → role-based dashboard variant

mobile:
- visible: true
- bottom_candidate: true for all roles
- more_group: none

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show my dashboard summary"
- "Explain these KPIs"
- "Show top risks"

---

## Page: Chairman Dashboard

route: /dashboard/chairman

view_feature: dashboards.chairman

navigation:
- appears_in_sidebar: false
- default_for_role: CHAIRMAN_FOUNDER

actions:
- open_finance_drilldown → dashboards.chairman → show
- open_ai_insights → dashboards.chairman → show
- export_summary → dashboards.export → hide

roles:
- CHAIRMAN_FOUNDER → full
- COMPANY_CEO → optional/cross-institution variant
- others → none

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show institution health"
- "Which campus is underperforming?"
- "Show finance risks"

---

## Page: Finance Dashboard

route: /dashboard/finance

view_feature: dashboards.finance

navigation:
- appears_in_sidebar: true for finance-heavy roles
- group: Fees & Finance
- label: Finance Dashboard

actions:
- open_fee_drilldown → dashboards.finance → show
- open_expense_drilldown → dashboards.finance → show
- export_finance_snapshot → dashboards.export → hide

roles:
- CHAIRMAN_FOUNDER → full
- SUPER_ADMIN → full
- FINANCE → full
- CAMPUS_ADMIN → partial
- PRINCIPAL → none unless allowed

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show overdue amount"
- "Why is profit lower this month?"
- "Show expense spikes"

---

## Page: Principal Dashboard

route: /dashboard/principal

view_feature: dashboards.principal

navigation:
- appears_in_sidebar: false
- default_for_role: PRINCIPAL

actions:
- open_attendance_issue → dashboards.principal → show
- open_risk_students → dashboards.principal → show

roles:
- PRINCIPAL → full
- VICE_PRINCIPAL → full
- SUPER_ADMIN → optional view
- others → none

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show academic risks"
- "Which classes need attention?"

---

## Page: Teacher Dashboard

route: /dashboard/teacher

view_feature: dashboards.teacher

navigation:
- appears_in_sidebar: false
- default_for_role: TEACHER

actions:
- open_take_attendance → attendance.mark → hide
- open_homework → homework.create → hide
- view_class_alerts → dashboards.teacher → show

roles:
- TEACHER → full
- SUPER_ADMIN → optional view
- others → none

mobile:
- visible: true
- bottom_candidate: false
- more_group: none

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show my classes"
- "Which students are weak?"
- "What should I do today?"

---

## Page: Parent Dashboard

route: /dashboard/parent

view_feature: dashboards.parent

navigation:
- appears_in_sidebar: false
- default_for_role: PARENT

actions:
- open_attendance → attendance.view → show
- open_fees → fees.view → show
- open_homework → homework.view → show

roles:
- PARENT → full for own ward only
- others → none

mobile:
- visible: true
- bottom_candidate: false
- more_group: none

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show my child's progress"
- "What is pending for my child?"

---

## Page: AI Insights Tab

route: /dashboard/ai-insights

view_feature: dashboards.ai

navigation:
- group: Dashboard
- label: AI Insights

actions:
- open_insight_detail → dashboards.ai → show
- trigger_refresh → dashboards.ai → hide
- open_related_module → dashboards.ai → show

roles:
- CHAIRMAN_FOUNDER → full
- SUPER_ADMIN → full
- PRINCIPAL → partial
- TEACHER → partial
- FINANCE → partial
- PARENT → limited child-specific insights only

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show AI insights"
- "What needs attention today?"