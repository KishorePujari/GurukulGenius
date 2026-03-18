# Academics Module Technical Spec

## Backend Surface

Route:
- academics.ts

Service area:
- course workflows
- section workflows
- assignment role workflows
- section assignment workflows
- attendance-policy mappings

## Data Model References

Migration/data references currently associated:
- campus course sections (`029`)
- academic year course offerings (`030`)
- section teacher/role assignments (`044`, `048`)

## Current Technical Rules

- academic records constrained by institution and campus
- assignment candidate lists must respect active staff and scope filters
- course/section mappings must validate academic-year compatibility where applicable
- attendance-policy mappings must integrate with attendance effective resolution logic

## Implementation Notes

- preserve separation between:
  - course/program level setup
  - section-level setup
  - role catalog management
  - staff assignment composition
- keep route thin and place enforcement in service layer
- staff candidate lookups must use active staff + permitted scope
- timetable/exam support is currently lighter and should expand incrementally