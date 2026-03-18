# AI Tutor Architecture

This document defines the architecture for the Gurukul Genius AI Tutor.

The AI Tutor is not a generic chatbot. It is a student-aware, subject-aware, level-aware tutoring system that provides:

- personalized explanations
- adaptive practice
- step-based guidance
- vocabulary support
- reading support
- life-skills learning assistance
- progress-aware interventions

The tutor must operate in a controlled, explainable, and institution-safe way.

---

# 1. Purpose

The AI Tutor exists to help students learn at their actual level, not just their class level.

The tutor must support:

- subject-wise learning level differences
- topic-wise weaknesses
- historical performance signals
- diagnostic-driven personalization
- teacher visibility and control
- parent-facing progress summaries

Example:

A Grade 6 student may be:
- Grade 4 in English vocabulary
- Grade 5 in reading comprehension
- Grade 7 in arithmetic

The AI Tutor must adapt to this.

---

# 2. AI Tutor Design Principles

## 2.1 Student-Specific
The tutor must use:
- student learning profile
- mastery history
- weak areas
- recent performance
- assigned learning path
- class/grade context

## 2.2 Subject-Specific
The tutor should never treat all subjects equally.

The tutoring logic for:
- maths
- english
- science
- reading
- life skills

must differ appropriately.

## 2.3 Explainable
The tutor must be able to explain:
- why a recommendation was made
- why a topic is considered weak
- why difficulty changed
- why a learning path was updated

## 2.4 Grounded
The tutor should respond using:
- approved institution content
- uploaded books/resources
- structured vocabulary banks
- approved life-skills modules
- curriculum-mapped material

The tutor must not behave like an unconstrained general web chatbot.

## 2.5 Human-Overridable
Teachers and admins must be able to:
- override AI path
- assign manual interventions
- lock/unlock topic sequencing
- suppress inappropriate recommendations

---

# 3. Core Tutor Capabilities

The AI Tutor should support the following categories of behavior.

## 3.1 Explain
The tutor explains concepts in a student-appropriate manner.

Examples:
- explain fractions using visuals and simple wording
- explain synonyms with examples
- explain budgeting to a Grade 7 student

## 3.2 Guide
The tutor walks the student through solving a problem step by step.

Examples:
- math worked examples
- grammar correction
- reading comprehension hints

## 3.3 Practice
The tutor generates or selects practice items based on current level.

Examples:
- 5 easy questions
- 10 medium vocabulary drills
- sentence formation practice
- comprehension quiz

## 3.4 Diagnose
The tutor identifies likely weak areas based on:
- diagnostic assessments
- practice mistakes
- repetition failure
- low mastery
- low reading accuracy
- unfinished learning nodes

## 3.5 Adapt
The tutor adjusts content or difficulty based on observed performance.

Examples:
- reduce difficulty
- return to prerequisite skill
- switch from test mode to guided mode
- increase repetition for weak vocabulary

## 3.6 Motivate
The tutor should encourage and guide, not punish.

Tone should be:
- positive
- patient
- confidence-building
- child-safe

---

# 4. Tutor Architecture Layers

The AI Tutor should be implemented as multiple coordinated layers.

## 4.1 Context Resolver
Builds the tutoring context for a request.

Inputs:
- student_id
- institution_id
- subject_id
- topic_code
- current class
- current learning level
- recent assessments
- current path node
- teacher overrides
- active content constraints

Output:
- tutor_context object

## 4.2 Knowledge Retrieval Layer
Retrieves approved content and relevant facts.

Sources:
- content library
- vocabulary bank
- reading materials
- learning path nodes
- diagnostic results
- teacher-provided notes
- life-skills modules

Output:
- grounded_reference_set

## 4.3 Tutor Orchestration Layer
Determines what the tutor should do.

Possible modes:
- explain mode
- guided practice mode
- hint mode
- quiz mode
- vocabulary mode
- reading support mode
- life-skills coaching mode

Output:
- tutor_action_plan

## 4.4 Response Generation Layer
Generates the student-facing response using:
- tutoring mode
- student level
- subject type
- approved references
- safety and tone rules

## 4.5 Learning Signal Extractor
After each interaction, extracts signals such as:
- confusion indicator
- repeated error
- confidence gain
- mastery gain
- topic struggle
- question abandonment

These signals update learning profile inputs.

---

# 5. Tutor Modes

## 5.1 Explain Mode
Used when the student asks:
- what is this?
- explain this concept
- what does this word mean?

Output should include:
- short explanation
- simple example
- optionally one quick practice prompt

## 5.2 Guided Solve Mode
Used when the student says:
- help me solve this
- I do not understand this problem

Output should include:
- step-by-step breakdown
- one step at a time if needed
- optional hint before full answer

## 5.3 Practice Mode
Used when the student wants:
- practice
- test me
- more examples

Output should include:
- adaptive questions
- immediate feedback
- solution explanation

## 5.4 Vocabulary Mode
Used for language learning.

Output may include:
- meaning
- synonym
- antonym
- example sentence
- usage task
- difficulty-appropriate reinforcement

## 5.5 Reading Support Mode
Used when the student is reading a passage or book-linked content.

Output may include:
- key word meanings
- passage summary
- comprehension questions
- reading difficulty assistance

## 5.6 Life Skills Mode
Used for:
- money basics
- budgeting
- safety
- communication
- digital literacy
- ethics / decisions

Output should be practical, age-appropriate, and contextual.

---

# 6. Student Context Model

The tutor must consume a structured student context.

Suggested fields:

- institution_id
- student_id
- current_grade
- subject_id
- current_learning_level
- current_topic_code
- current_path_id
- weak_areas_json
- strengths_json
- recent_error_patterns_json
- recent_assessment_summary_json
- vocabulary_level
- reading_level
- preferred_language
- teacher_override_json
- guardian_visibility_rules

This context must be resolved server-side.

---

# 7. Personalization Logic

## 7.1 Baseline Inputs
Personalization should use:
- previous year marks
- current year marks
- diagnostic test results
- recent quizzes
- assignment completion
- reading performance
- vocabulary mastery
- attendance patterns if relevant
- teacher observations if available

## 7.2 Subject-Wise Levels
Levels should be tracked independently by subject and even topic.

Examples:
- Maths level 4
- English vocabulary level 3
- Reading level 5
- Life skills financial literacy level 2

## 7.3 Difficulty Adjustment Rules
If student performs well:
- increase challenge gradually
- reduce hints
- add stretch tasks

If student struggles:
- reduce complexity
- revisit prerequisites
- provide more examples
- use guided mode

---

# 8. Explainability Requirements

Every recommendation or change must be explainable.

Examples:
- "Student is weak in fractions because last 3 assessments on related skills scored below threshold."
- "Vocabulary practice is recommended because mastery on 15 recently introduced words is still low."
- "Life-skills budgeting module recommended because grade band allows it and financial literacy path is incomplete."

The system must store reason metadata where practical.

---

# 9. Teacher Control Layer

Teachers must remain in control.

Teacher controls should include:
- assign manual learning path
- override AI-generated path
- lock/unlock sequence
- mark skill as manually reviewed
- hide certain content
- add recommended content
- suppress incorrect recommendation

Teacher review is especially important for:
- promotions
- remediation plans
- sensitive learning interventions

---

# 10. Parent Visibility Layer

Parents should not see raw model complexity.

They should see:
- strengths
- weak areas
- progress
- suggested support actions
- life skills progress
- reading growth
- learning time / engagement

Avoid exposing:
- internal model internals
- confusing confidence metrics without explanation
- ranking that harms child confidence

---

# 11. Safety Rules

The AI Tutor must be child-safe and education-safe.

Rules:
- no unsafe, abusive, sexual, violent, or harmful output
- no shaming language
- no revealing sensitive student data
- no cross-student comparisons by identity
- no medical/legal/financial advice beyond approved learning scope
- no unsupported factual claims when grounded content exists

The tutor should prefer:
- approved content
- age-appropriate explanation
- safe and encouraging tone

---

# 12. Data Logging and Audit

The tutor must log sessions for quality, analytics, and accountability.

Logged entities should include:
- session start/end
- subject/topic
- tutor mode
- prompt category
- response metadata
- learning signal output
- recommendation reason
- override use
- unsafe/blocked event if applicable

Do not log sensitive raw data unnecessarily.

---

# 13. AI Recommendation Types

The tutor and AI engine may recommend:

- next lesson
- prerequisite review
- extra practice
- vocabulary revision
- reading passage
- life-skills module
- teacher intervention
- parent support action

Each recommendation should include:
- recommendation_type
- subject
- topic
- difficulty
- reason
- urgency
- expected_outcome

---

# 14. Life Skills AI Strategy

Life skills should be age-banded and contextual.

Example categories:
- money and saving
- budgeting
- communication
- online safety
- emotional intelligence
- decision making
- ethics
- entrepreneurship basics

Examples by grade:
- Grade 3: saving coins, needs vs wants
- Grade 6: budgeting basics, money value
- Grade 9: interest, digital payments, fraud awareness
- Grade 11: tax basics, investing basics, entrepreneurship

AI should recommend life-skills paths based on:
- grade band
- completion progress
- institution enablement
- optional parent/teacher preferences

---

# 15. Vocabulary and Reading AI Strategy

For English and reading, the tutor should support:

## Vocabulary
- meaning
- synonym
- antonym
- usage
- sentence building
- mastery tracking

## Reading
- reading material recommendation
- comprehension questions
- difficulty adaptation
- reading level progression
- key phrase explanation

Content should be grounded in:
- approved books
- ingested text
- institution or board-approved materials

---

# 16. Architecture Components

Recommended internal components:

- Tutor Context Service
- Learning Profile Service
- Mastery Service
- Recommendation Engine
- Content Retrieval Service
- Vocabulary Engine
- Reading Engine
- Life Skills Recommendation Engine
- Teacher Override Service
- Tutor Session Logger
- Safety and Moderation Layer

---

# 17. Performance and Scalability

The tutor system must scale efficiently.

Guidelines:
- cache stable student profile fragments where safe
- keep tutoring context resolution efficient
- avoid recomputing full mastery on every tutor request
- recompute learning profile asynchronously where possible
- use event-driven updates from assessments and practice sessions

---

# 18. Non-Negotiable Rules

The AI Tutor must:

- be grounded in approved content
- use student-specific and subject-specific context
- support explainable recommendations
- allow teacher override
- log critical tutoring events
- preserve tenant isolation
- remain child-safe
- avoid acting like an uncontrolled general chatbot