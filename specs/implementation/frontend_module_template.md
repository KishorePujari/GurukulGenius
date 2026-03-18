# Frontend Module Template

This document defines how every frontend module must be implemented in Gurukul Genius.

It ensures:
- consistent folder structure
- predictable code organization
- reusable patterns
- compatibility with shell + tokens
- clean separation of concerns

This applies to ALL modules:
- attendance
- fees
- HR
- transport
- visitor
- LMS
- library
- dashboards
- AI modules

---

# 1. Module Folder Structure

Each module must follow this structure:
/web/modules/{module_name}/
├── pages/
│ ├── {page_name}.html
│ ├── {page_name}.js
│ ├── {page_name}.css (optional)
│
├── components/
│ ├── {component_name}.js
│
├── services/
│ ├── {module_name}.service.js
│
├── state/
│ ├── {module_name}.state.js
│
├── utils/
│ ├── formatters.js
│ ├── validators.js
│
├── config/
│ ├── routes.js
│ ├── permissions.js
│
├── index.js


---

# 2. Responsibilities by Layer

## 2.1 pages/
Handles:
- rendering UI
- binding events
- calling services
- managing view state

Must NOT:
- contain API logic
- contain business rules

---

## 2.2 components/
Reusable UI blocks:
- cards
- lists
- drawers
- charts
- widgets

Must:
- accept props
- be reusable across pages

---

## 2.3 services/
Handles:
- API calls
- request building
- response normalization

Must:
- call `/v1/...` endpoints
- handle errors
- return clean data

---

## 2.4 state/
Handles:
- page state
- filters
- selections
- caching

---

## 2.5 utils/
Handles:
- formatting
- validation
- small helpers

---

## 2.6 config/
Handles:
- route definitions
- permission mappings
- feature flags (if needed)

---

# 3. Page Implementation Pattern

Each page JS must follow this pattern:

```javascript
// 1. Initialize page
initPage()

// 2. Load data
loadData()

// 3. Render UI
render()

// 4. Bind events
bindEvents()

# 4. Standard Page Lifecycle

Step 1: Init

read route params

read filters

initialize state

Step 2: Load Data

call service

handle loading state

handle error

Step 3: Render

render content

render empty state if needed

render components

Step 4: Bind Events

button clicks

filter changes

row actions

bulk actions

# 5. API Service Pattern

Example:

export async function getStudents(params) {
  return api.get('/v1/students', params)
}

export async function createStudent(data) {
  return api.post('/v1/students', data)
}

Rules:

no hardcoded URLs outside service

all APIs go through service layer

# 6. State Management Pattern

Example:

const state = {
  filters: {},
  list: [],
  loading: false,
  error: null
}

Rules:

single source of truth per page

update state → trigger render

# 7. Rendering Pattern

Use:

template functions OR

component render functions

Example:

function render() {
  if (state.loading) return renderSkeleton()
  if (state.error) return renderError()
  if (!state.list.length) return renderEmpty()

  renderTable(state.list)
}

# 8. Event Handling Pattern

Example:

document.getElementById('saveBtn').onclick = onSave

Rules:

keep handlers small

call services inside handlers

update state after response

# 9. Component Pattern

Example:

export function StudentCard(props) {
  return `
    <div class="card">
      <h3>${props.name}</h3>
    </div>
  `
}

Rules:

stateless where possible

reusable

accept props only

# 10. Error Handling

All API calls must:

catch errors

update state.error

show UI error

Example:

try {
  const data = await getStudents()
  state.list = data
} catch (e) {
  state.error = e.message
}
# 11. Loading Handling

Must show:

skeleton OR

loading indicator

Never:

blank screen

# 12. Empty State Handling

Must show:

message

CTA

Example:
"No students found. Add your first student."

# 13. RBAC Handling

Each page must:

check permissions from config

hide actions if not allowed

disable actions if restricted

# 14. Demo Mode Handling

Global flag:

isDemoMode

Rules:

allow interaction

block save API

show demo message

Example:

if (isDemoMode) {
  showDemoMessage()
  return
}
# 15. Shell Integration

Pages must:

mount inside shell

not create navbar/sidebar

respect theme and branding

# 16. Mobile Handling

switch table → card list

reduce columns

optimize click targets

respect bottom nav

# 17. Guru Integration

Pages can call:

openGuru({
  context: 'attendance',
  data: state
})
# 18. Logging (Optional but Recommended)

Track:

page load

major actions

failures

# 19. Performance Rules

debounce search

paginate large lists

lazy load heavy components

cache where possible

# 20. Example Module
/web/modules/attendance/
  pages/
    take-attendance.html
    take-attendance.js
  services/
    attendance.service.js
  components/
    student-card.js
# 21. Non-Negotiable Rules

no API calls inside UI templates

no business logic inside HTML

no direct DOM chaos (keep structured)

all modules follow same pattern

reusable components preferred

demo mode must be handled

RBAC must be respected

