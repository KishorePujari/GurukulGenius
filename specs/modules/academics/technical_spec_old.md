# Academics Module — Technical Spec

## Backend surface
- Route: `academics.ts`
- Services: course/section and assignment workflows

## Data model references
- Campus course sections (`029`)
- Academic year course offerings (`030`)
- Section teacher/role assignments (`044`, `048`)

## Rules
- Academic records constrained by institution and campus.
- Assignment candidate lists must respect active staff + scope filters.
