# LMS and AI Learning Technical Spec

## Backend Surface

Recommended route groups:
- lms-content.ts
- lms-assignments.ts
- lms-assessments.ts
- lms-learning.ts
- lms-ai.ts
- lms-life-skills.ts

These may initially be grouped under a single route and split later.

## Service Areas

- content library service
- assignment service
- quiz/assessment service
- diagnostic service
- learning profile service
- personalized path service
- AI tutor orchestration service
- vocabulary engine service
- reading engine service
- life skills service
- learning analytics service

## Technical Rules

- learning data must be institution scoped
- student learning profile must be student + subject + topic aware
- AI recommendations must be explainable and traceable
- learning path generation must support re-baselining after new diagnostics
- content ingestion must preserve source metadata
- vocabulary and reading systems must support content-linked extraction and structured word banks
- life skills content must be grade-band aware

## AI Design Notes

AI tutor should not be treated as one generic chat box.

It should operate using:
- student context
- subject context
- learning level
- topic mastery
- recent error patterns
- approved institutional content

## Performance Notes

- content library should support indexing/filtering
- learning analytics should use summary/cache tables
- AI tutor events should be logged efficiently
- large content ingestion and extraction should be asynchronous