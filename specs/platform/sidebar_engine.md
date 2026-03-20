# Sidebar Engine

This document defines the runtime sidebar and navigation engine for Gurukul Genius.

It connects:

- capability system
- tenant capability overrides
- role permissions
- user overrides
- navigation grouping
- shell rendering
- mobile bottom navigation

This file should be used together with:

- specs/platform/capability_system.md
- specs/navigation/overview.md
- specs/navigation/grouping_rules.md
- specs/navigation/role_sidebars.md
- specs/navigation/function_to_navigation_map.md
- specs/navigation/mobile_navigation_rules.md
- specs/navigation/mobile_bottom_nav.md
- specs/navigation/shell_contract.md

---

# 1. Purpose

The Sidebar Engine is responsible for building navigation dynamically.

It ensures that:

- users only see what is enabled
- users only see what they are allowed to use
- company-level features can be turned on/off globally
- tenant-level features can be turned on/off per institution
- role-specific experiences remain clean
- menu visibility and action visibility stay aligned

This must apply to:
- desktop sidebar
- tablet sidebar
- mobile more drawer
- mobile bottom nav
- quick action rows
- optional in-page module tabs where derived from capabilities

---

# 2. Core Principle

Navigation must never be hardcoded as a static visual list.

It must be computed from:

1. software capability state
2. tenant capability state
3. role permission state
4. user override state
5. navigation mapping metadata
6. platform context (desktop/mobile)

---

# 3. Navigation Resolution Flow

When building menu visibility for a user:

## Step 1
Resolve active user profile:
- user_id
- active role
- active institution
- active campus if relevant

## Step 2
Resolve enabled capabilities:
- software-level enabled capabilities
- tenant-level enabled capabilities

## Step 3
Resolve allowed features:
- role permissions
- institution role overrides if applicable
- user overrides

## Step 4
Load navigation metadata:
- group
- label
- icon
- route
- parent/child structure
- required capability
- required feature for view
- required feature for action entries where applicable
- platform visibility rules

## Step 5
Filter and build:
- desktop sidebar
- mobile bottom nav
- mobile more drawer
- dashboard quick actions

---

# 4. Sidebar Engine Inputs

The engine requires at least these inputs.

## 4.1 User Context
- user_id
- active_role_code
- institution_id
- campus_id nullable
- current_platform (desktop / tablet / mobile)
- current_workspace

## 4.2 Capability Context
- software capabilities enabled/disabled
- tenant capabilities enabled/disabled

## 4.3 Permission Context
- effective features allowed
- effective features denied
- read-only vs manage access

## 4.4 Navigation Registry
Metadata for all nav items.

---

# 5. Navigation Registry Model

Each navigation item should be defined in a registry.

Suggested fields:

- nav_code
- nav_label
- nav_type
- route
- icon
- group_code
- parent_nav_code nullable
- sort_order
- required_capability_code nullable
- required_feature_code nullable
- view_feature_code nullable
- action_feature_code nullable
- desktop_visible
- mobile_visible
- mobile_bottom_candidate
- quick_action_candidate
- settings_item_flag
- software_capability_scope
- institution_scope
- role_recommendation_json nullable
- status

---

# 6. Navigation Item Types

## GROUP
Used for group headers.
Examples:
- Software Capabilities
- Settings
- Fees & Finance

## LINK
Standard page link.
Examples:
- Students
- Attendance
- Library

## ACTION_LINK
High-frequency direct action.
Examples:
- Take Attendance
- Fee Collection
- Visitor Check-in

## SETTINGS_LINK
Configuration-oriented link.
Examples:
- Attendance Settings
- Fee Plans
- Payroll Settings

## EXTERNAL_OR_TOOL
Reserved for future integrations/tools if needed.

---

# 7. Capability-Aware Visibility Rules

## 7.1 Capability Disabled at Software Level
If capability is disabled globally:
- hide all related nav items
- hide all related quick actions
- deny related API actions
- deny deep-link access

Example:
STORE disabled globally
→ no Store menu for anyone

## 7.2 Capability Disabled at Tenant Level
If capability is enabled globally but disabled for institution:
- hide all related tenant-facing nav items
- deny page access
- deny related APIs

Example:
SMS capability enabled globally
but disabled for tenant A
→ tenant A users do not see SMS-related menu/actions

Rule:
- UI hiding is mandatory, but API guard remains authoritative.
- Deep links to disabled modules must redirect to dashboard with a capability-disabled message.

## 7.3 Capability Enabled but User Lacks `.view`
If capability is enabled but user lacks view permission:
- hide the menu item
- block direct route access
- do not show action button

Rule:
- Parent menu sections with no visible children should not render.

## 7.4 Capability Enabled and User Has `.view` but not `.manage`
- show menu
- allow page access
- hide create/edit/delete/manage actions as needed

Example:
`users.view` only
→ user sees Users page
→ user does not see Add User, Edit User, Disable User

---

# 7.5 Platform Settings Group Rule

`Platform Settings` is company-focused configuration. It may include:
- Software Capabilities
- Institution Management
- Campus Management
- Software Class Roles
- Master Data (platform catalogs)

Visibility:
- primarily COMPANY_CEO / COMPANY_ASSOCIATE
- hidden for non-company roles unless explicitly granted by policy.

---

# 8. Feature-to-UI Mapping Rules

The engine must support granular UI control.

## Example: Users Capability

Capability:
- USERS

Auto-generated features may include:
- users.view
- users.create
- users.update
- users.delete
- users.manage

UI rules:
- if `users.view` -> show Users menu
- if `users.create` -> show Add User button
- if `users.update` -> show Edit actions
- if `users.delete` -> show Delete/Disable actions
- if `users.manage` -> show advanced controls

This same model should apply to all capabilities.

---

# 9. Grouping Rules

The engine must respect existing grouping strategy.

## 9.1 Software Capabilities
Visible primarily to company roles.

Examples:
- Countries
- States
- Languages
- Qualifications
- Boards
- Departments
- Designations
- Attendance Statuses
- Leave Types
- Fee Categories
- Asset Categories
- Payment Modes
- Document Types

## 9.2 Settings
Visible to institution and campus leadership.

Examples:
- Courses / Programs
- Subjects
- Sections / Batches
- Attendance Settings
- Fee Plans
- Exam Settings
- Payroll Settings
- Notification Templates
- Report Templates
- Pickup Rules
- Library Policies

## 9.3 Root Actions
Visible when a task is high-frequency and role-critical.

Examples:
- Teacher -> Take Attendance
- Teacher -> Attendance Review
- Finance -> Fee Collection
- Security -> Visitor Check-in
- Librarian -> Issue / Return

---

# 10. Role Experience Rules

The sidebar engine must preserve role-first UX.

## Company Roles
Should emphasize:
- Institutions
- Software Capabilities
- Administration
- Reports
- AI Insights

Should not show daily school operational root actions.

## Institution Admin Roles
Should emphasize:
- Students
- Staff
- Attendance
- Exams
- Fees & Finance
- Transport
- Settings
- Reports

## Teacher
Should emphasize:
- Take Attendance
- Attendance Review
- Homework
- Classes
- Students
- Marks Entry
- Messages

## Parent
Should emphasize:
- Attendance
- Fees
- Homework
- Exams
- Transport
- Messages
- Progress
- Library

## Security
Should emphasize:
- Visitor Check-in
- Active Visitors
- Pickup Requests
- Security Incidents

---

# 11. Desktop Sidebar Rules

## 11.1 Expanded Sidebar
Show:
- icons
- labels
- nested children
- group headers
- active highlight
- capability-filtered structure

## 11.2 Collapsed Sidebar
Show:
- icons only
- tooltips/hover labels
- active highlight
- expandable behavior where appropriate

Rules:
- collapsed mode must still respect capability filtering
- page content must not assume expanded labels

---

# 12. Mobile Navigation Rules

The sidebar engine must also output mobile navigation structures.

## 12.1 Bottom Nav
Must be shell-owned and dynamically generated.

Typical items:
- Dashboard
- Tasks / direct action
- Notifications
- Guru
- More

The exact second slot may vary by role:
- Teacher -> Take Attendance
- Parent -> Attendance
- Finance -> Fee Collection
- Security -> Check-in

## 12.2 More Drawer
Contains secondary items grouped into:
- Work
- Records
- Reports
- Settings

The engine should return grouped drawer items per role and capability context.

---

# 13. Quick Action Generation

The sidebar engine should also provide quick action candidates for dashboards.

Examples:
- Teacher -> Take Attendance, Homework, Marks Entry
- Finance -> Collect Fee, View Dues, Generate Receipt
- Security -> Check-in Visitor, Pickup Requests, SOS
- Librarian -> Issue Book, Return Book, Search Catalog

Quick actions must be filtered by:
- capability
- permission
- platform relevance

---

# 14. Route Access Guard Rules

Menu hiding alone is not enough.

If a user manually enters a URL/route:
- engine-level route guard must re-evaluate access
- unauthorized access must redirect safely

Suggested outcomes:
- redirect to dashboard
- show access denied page
- show capability disabled message if relevant

---

# 15. Deep Linking Rules

If a page is accessible through notification/task/Guru:
- sidebar visibility and route access must still be validated
- hidden menu does not imply hidden route if user is authorized and route is contextual
- but capability-disabled modules must always be blocked

Example:
A principal may open a student detail from a task without Student group being top-level prominent on mobile.

---

# 16. Settings Search Support

Because Settings and Software Capabilities may become large, the engine should support searchable metadata.

Search should allow:
- nav_label
- alias keywords
- capability code
- group name

Examples:
Search:
- "attendance mode"
- "subjects"
- "boards"
- "fee category"

Search results must still respect capability + permission rules.

---

# 17. Codex Automation Rules

When a new capability/module is added, Codex must:

## Step 1
Register capability

## Step 2
Register default features
Examples:
- `.view`
- `.create`
- `.update`
- `.delete`
- `.manage`
- optional `.settings`, `.approve`, `.export`

## Step 3
Register nav items
Examples:
- root menu item if needed
- settings item if needed
- quick action if needed
- mobile mapping if needed

## Step 4
Map page routes to feature requirements

## Step 5
Map action buttons to feature requirements

This ensures UI and access stay in sync automatically.

---

# 18. Example Capability Mappings

## 18.1 ATTENDANCE
Capability:
- ATTENDANCE

Possible nav:
- Teacher root: Take Attendance
- Teacher root: Attendance Review
- Parent root: Attendance
- Admin group: Attendance
- Settings: Attendance Settings, Attendance Modes

Example features:
- attendance.view
- attendance.mark
- attendance.edit
- attendance.manage
- attendance.settings

## 18.2 STORE
Capability:
- STORE

Possible nav:
- Admin group: Store
- Store staff root: Distribution
- Settings: Store Settings / Catalog Rules if needed
- Parent view: Store / Distribution Status

If STORE disabled for tenant:
- all such entries disappear

## 18.3 USERS
Capability:
- USERS

Possible nav:
- Admin -> Users
- Settings/Admin -> Roles & Permissions

Action visibility:
- users.view -> page visible
- users.create -> Add User button visible
- users.update -> edit actions visible
- users.delete -> disable/delete actions visible

---

# 19. Suggested Backend/Frontend Contracts

## Backend
Provide an endpoint that returns effective navigation for current user context.

Suggested output:
- sidebar groups
- sidebar links
- mobile bottom nav items
- mobile more drawer groups
- quick actions
- route guards metadata

## Frontend
The shell should:
- consume this structure
- render sidebar and mobile nav
- avoid hardcoded menu logic beyond shell renderer behavior

---

# 20. Suggested Output Shape

Example conceptual response:

{
  "sidebar": [
    {
      "group": "Attendance",
      "items": [
        {
          "code": "TAKE_ATTENDANCE",
          "label": "Take Attendance",
          "route": "/attendance/take",
          "icon": "check-square"
        }
      ]
    }
  ],
  "mobile_bottom_nav": [
    { "code": "DASHBOARD", "label": "Dashboard", "route": "/dashboard" },
    { "code": "TAKE_ATTENDANCE", "label": "Take Attendance", "route": "/attendance/take" },
    { "code": "NOTIFICATIONS", "label": "Notifications", "route": "/notifications" },
    { "code": "GURU", "label": "Guru", "route": "/guru" },
    { "code": "MORE", "label": "More", "route": "/more" }
  ],
  "quick_actions": [
    { "code": "TAKE_ATTENDANCE", "label": "Take Attendance" }
  ]
}

---

# 21. Auditability

Changes to navigation-driving controls should be auditable.

Track:
- capability enabled/disabled
- tenant capability changes
- role permission changes
- user overrides
- nav registry changes if admin-editable later

---

# 22. Non-Negotiable Rules

- sidebar must be capability-aware
- sidebar must be permission-aware
- mobile nav must be derived from same source of truth
- hidden menu is not enough; route/API access must also be guarded
- company-level and tenant-level capability controls must affect UI immediately
- Codex must register capability + features + nav metadata together for each new module
