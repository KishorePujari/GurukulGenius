# Content Ingestion Pipeline

This document defines how Gurukul Genius ingests, structures, enriches, and exposes educational content for LMS, AI Learning, Vocabulary, Reading, and Life Skills modules.

The content ingestion pipeline is critical because the AI Tutor and LMS depend on approved, structured, retrievable learning material.

---

# 1. Purpose

The content ingestion pipeline exists to:

- accept uploaded educational content
- normalize and structure content
- map content to curriculum/grade/subject/topic
- extract vocabulary and concept signals
- create reusable learning objects
- make content available to LMS and AI Tutor
- preserve source traceability

The pipeline should support content from:

- institution-uploaded books
- teacher notes
- worksheets
- PDFs
- board books
- recommended reading lists
- life-skills modules
- vocabulary sources

---

# 2. Ingestion Design Principles

## 2.1 Approved Content Only
Only approved and institution-allowed content should be used for grounding and learning flows.

## 2.2 Structured Before Intelligent
Raw files should be transformed into structured learning objects before being used by AI systems.

## 2.3 Traceable
Every extracted item must preserve source references.

## 2.4 Reusable
Extracted content should be reusable across:
- lessons
- assignments
- vocabulary practice
- reading journeys
- AI tutoring
- reports

## 2.5 Tenant Safe
Institution-owned content must remain institution scoped unless explicitly marked as platform content.

---

# 3. Content Source Types

Supported source types should include:

- PDF book
- text document
- presentation/slides
- worksheet
- teacher-authored lesson
- question bank
- reading book
- life-skills module
- board-aligned textbook extract
- vocabulary list

Each source should preserve:
- institution ownership
- copyright/usage status if tracked
- uploader
- upload date
- source metadata

---

# 4. Pipeline Stages

The content ingestion pipeline should follow these stages.

## Stage 1: Upload / Registration
Register the content source.

Store metadata such as:
- institution_id
- uploader
- content type
- subject
- grade band
- source title
- source author/publisher if relevant
- language
- file reference

## Stage 2: Extraction
Extract structured text or metadata from the source.

Possible outputs:
- chapters
- sections
- topics
- paragraphs
- questions
- vocabulary candidates
- reading passages

## Stage 3: Structuring
Transform extracted content into structured learning units.

Examples:
- lesson chunk
- reading passage
- vocabulary item
- concept explanation
- assignment source
- practice source

## Stage 4: Annotation
Enrich content with:
- subject
- topic
- grade band
- difficulty level
- skill tags
- concept tags
- vocabulary tags
- life-skills tags

## Stage 5: Review / Approval
Content or extracted units may require review.

Review states:
- draft
- review pending
- approved
- rejected
- archived

## Stage 6: Publication
Approved content becomes available to:
- LMS library
- AI tutor grounding
- vocabulary engine
- reading engine
- life-skills engine

---

# 5. Content Granularity Model

Content should be stored at multiple granularities.

## 5.1 Source Document
The uploaded source itself.

Examples:
- English textbook PDF
- math worksheet
- financial literacy booklet

## 5.2 Content Unit
A structured section of content.

Examples:
- chapter
- topic
- concept explanation
- worksheet page
- reading passage

## 5.3 Learning Object
A reusable instructional artifact.

Examples:
- lesson
- example
- exercise
- question set
- flash card
- vocabulary item

The system should make it possible to derive multiple learning objects from one source.

---

# 6. Curriculum and Skill Mapping

Every content item should be mappable to:

- board
- subject
- class/grade band
- topic code
- skill code
- difficulty level
- life-skill category if applicable

This mapping is essential for:
- assignments
- diagnostics
- personalized learning paths
- AI tutor recommendations

---

# 7. Vocabulary Extraction Strategy

The ingestion pipeline should support vocabulary extraction from approved books and reading material.

For each extracted vocabulary item, store:
- word
- meaning
- synonym(s)
- antonym(s)
- example sentence(s)
- source reference
- grade band
- difficulty level
- subject relevance if any

The vocabulary engine should support:
- manual review
- institution-level approval
- student mastery tracking

Use cases:
- word learning from English books
- contextual vocabulary from science/social lessons
- reading assistance

---

# 8. Reading Extraction Strategy

The system should support reading-oriented extraction from approved material.

Reading objects may include:
- story passage
- article
- chapter excerpt
- comprehension set
- reading difficulty estimate
- key vocabulary references

This supports:
- reading journeys
- comprehension practice
- vocabulary support
- reading-level progression

---

# 9. Question and Practice Extraction

The system may extract or create:

- MCQ items
- descriptive questions
- fill-in-the-blank
- match-the-following
- short answer prompts
- vocabulary practice items

Questions may be:
- manually authored
- extracted from approved sources
- AI-generated from approved content under governed workflow

Every generated question should remain traceable to:
- source concept
- difficulty
- skill/topic

---

# 10. Life Skills Content Model

Life-skills content should be ingested and stored separately from purely academic content.

Categories may include:
- financial literacy
- communication
- digital safety
- critical thinking
- entrepreneurship
- ethics
- decision making
- emotional intelligence

Each item should support:
- grade band
- topic
- activity type
- reflection prompt
- assessment or practice hook

---

# 11. AI Grounding Rules

The AI Tutor and AI Learning Engine should use ingested content through a governed retrieval layer.

Rules:
- prefer institution-approved content first
- allow platform-approved defaults if institution content unavailable
- always keep source references
- do not let the tutor freely invent curriculum-grounded teaching when approved content exists

The retrieval process should return:
- relevant content units
- vocabulary items
- reading passages
- examples
- teacher notes if approved

---

# 12. Review and Approval Model

Not all extracted content should go live automatically.

The system should support review workflows for:
- extracted vocabulary
- generated questions
- life-skills modules
- AI-derived summaries
- teacher-uploaded public content

Recommended review roles:
- teacher
- subject lead
- principal/super admin
- content admin

---

# 13. Data Model Direction

Recommended entities include:

- content_sources
- content_units
- learning_objects
- content_annotations
- vocabulary_candidates
- approved_vocabulary_items
- reading_passages
- extracted_questions
- life_skills_content_items
- content_review_queue
- content_publication_logs

These can later connect to:
- lms_content_items
- vocabulary_bank
- reading_materials
- life_skills_modules

---

# 14. Suggested Metadata for Content

Each approved content item should ideally have:

- institution_id
- source_type
- source_reference
- title
- language
- subject_id
- grade_band
- topic_code
- skill_code
- difficulty_level
- content_status
- reviewer
- reviewed_at
- visibility_scope

Optional:
- estimated_time
- tags_json
- prerequisites_json

---

# 15. Asynchronous Pipeline Strategy

Large ingestion should be asynchronous.

Suitable async tasks:
- text extraction
- chapter segmentation
- vocabulary extraction
- reading difficulty estimation
- question extraction
- annotation suggestions
- concept tagging

Job states:
- queued
- processing
- review_pending
- completed
- failed

---

# 16. Error Handling and Review States

Pipeline must support recoverable failures.

Common failure types:
- unsupported file format
- extraction failed
- text quality low
- tagging incomplete
- review rejected

Content should not silently fail into production use.

---

# 17. Copyright and Governance Considerations

The system should preserve metadata on usage rights where relevant.

Suggested metadata:
- source_owner
- source_license_type
- institution_uploaded
- board_recommended
- internal_only
- external_reference

Institutions should be able to:
- disable content
- archive content
- restrict content to specific classes/roles

---

# 18. Search and Discovery

Ingested content should become searchable by:

- title
- subject
- topic
- grade
- skill
- difficulty
- life-skill category
- source type

This enables:
- teacher content reuse
- AI tutor retrieval
- reading recommendations
- assignment creation

---

# 19. Analytics and Feedback Loop

The system should track content usage and effectiveness.

Metrics may include:
- assignment usage
- quiz usage
- AI tutor retrieval frequency
- student engagement
- vocabulary success
- reading completion
- life-skills completion
- teacher reuse frequency

These signals can help:
- improve recommendations
- retire weak content
- prioritize better material

---

# 20. Non-Negotiable Rules

The content ingestion pipeline must:

- preserve source traceability
- remain tenant-safe
- support review before publication where needed
- structure content before AI usage
- support curriculum and skill mapping
- enable vocabulary and reading extraction
- support life-skills content
- operate asynchronously for large workloads