# Exams Module Technical Spec

## Backend Surface

Recommended route:
- exams.ts

Service areas:
- exam definitions
- component configuration
- subject mappings
- schedules
- marks entry
- marks review
- grading engine
- result publication
- report generation
- correction workflows
- analytics

## Technical Rules

- all exam data must be institution scoped
- class/program/campus scope must be validated against institution management and academics
- marks entry must validate student membership and subject/component mapping
- grading calculations should be deterministic and reproducible
- result publication should be stateful and auditable
- report card generation should use reporting framework templates
- corrections must not silently overwrite published history

## Performance Notes

- marks entry screens require efficient paging/filtering
- analytics should use summary/cache structures where useful
- bulk report card generation should support async processing
- heavy result publication and regeneration tasks may run via background job