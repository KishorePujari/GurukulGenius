# Institution Management Roles and Permissions

## Company Roles

### COMPANY_CEO
Can:
- create institutions
- edit institutions
- activate/deactivate institutions
- view all institutions
- manage platform-level institution settings
- assist with cross-institution support

### COMPANY_ASSOCIATE
Can:
- view institutions
- create/edit institutions if granted
- support onboarding
- assist with institutional setup

---

## Institution Roles

### CHAIRMAN_FOUNDER
Can:
- view institution profile
- view campuses
- view academic configuration
- review configuration reports
- manage selected institution settings if allowed

### SUPER_ADMIN
Can:
- manage institution profile
- create/edit campuses
- create academic years
- manage courses/programs
- manage classes/sections
- manage institutional defaults
- assign key academic/admin mappings

### CAMPUS_ADMIN
Can:
- view assigned campus profiles and academic years without changing school defaults
- manage campus classes/sections
- manage campus-level operational setup
- view institution-wide config where permitted

### PRINCIPAL
Can:
- view institution and campus academic structures
- manage academic structures where permitted
- manage classes/sections and teacher mapping where permitted

---

## Academic/Other Roles

### TEACHER
Can:
- view assigned course/class structure
- view academic year and timetable-relevant setup

### PARENT / STUDENT
Cannot access this module directly.

---

# Permission Codes

Suggested permission codes:

institution.view
institution.manage
campus.view
campus.manage
academic_year.view
academic_year.manage
program.view
program.manage
class.view
class.manage
branding.view
branding.manage
