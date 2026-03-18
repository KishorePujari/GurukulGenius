# Reading Level Engine

The Reading Level Engine estimates the reading ability of a student using behavioral signals from reading activity, vocabulary knowledge, comprehension scores, and reading speed.

This engine powers:

- personalized book recommendations
- vocabulary learning
- reading difficulty adaptation
- AI tutoring difficulty levels
- parent reading insights
- institutional literacy analytics

---

# Purpose

A student's grade does not always match their reading ability.

Example:

Student Grade: 6  
Detected Reading Level: 4.5

or

Student Grade: 6  
Detected Reading Level: 8.2

The Reading Level Engine calculates an approximate reading difficulty level that reflects the student's actual capability.

---

# Reading Level Scale

Reading levels follow a numeric scale.

Example:

1.0 = Grade 1  
2.0 = Grade 2  
3.0 = Grade 3  
...  
12.0 = Grade 12

Example output:

reading_level = 4.7

Meaning:

Grade 4 advanced reader.

---

# Input Signals

The engine uses multiple signals to estimate reading ability.

---

# Reading Activity Signals

Collected from library and digital reading.

Signals:

- books_started
- books_completed
- pages_read
- reading_time_minutes
- reading_frequency
- reading_streak_days

These indicate reading habit strength.

---

# Reading Speed Signals

Measure reading pace.

Metrics:

words_per_minute  
pages_per_minute

Extremely slow reading may indicate difficulty with text.

Extremely fast reading with low comprehension may indicate scanning without understanding.

---

# Vocabulary Signals

Track vocabulary strength.

Metrics:

- vocabulary_words_seen
- vocabulary_words_mastered
- vocabulary_practice_accuracy
- recall_rate

These signals are sourced from the Vocabulary Engine.

---

# Comprehension Signals

Collected through reading quizzes or comprehension checks.

Metrics:

- comprehension_score
- quiz_accuracy
- inference_questions_accuracy
- concept_understanding_score

Comprehension is a strong signal of reading capability.

---

# Difficulty Tolerance Signals

Measure how well a student handles harder content.

Signals:

- reading_time_per_page
- abandoned_books
- skipped_sections
- comprehension_failure_rate

These indicate whether difficulty is appropriate.

---

# Book Difficulty Index

Each book or digital resource has a difficulty level.

Field:

book_difficulty_level

Range:

1.0 – 12.0

Example:

Children Story Book → 2.3  
Adventure Novel → 5.8  
Scientific Text → 9.5

---

# Book Difficulty Calculation

Book difficulty can be estimated using:

1. word difficulty
2. sentence complexity
3. concept complexity

Example metrics:

average_word_length  
rare_word_percentage  
sentence_length_average  
clause_density  

Difficulty score can be calculated during content ingestion.

---

# Reading Session Tracking

Each reading session should record:

student_id  
resource_id  
start_time  
end_time  
pages_read  
reading_duration  
reading_speed  

Sessions feed the reading engine.

---

# Reading Level Calculation

Reading level is calculated using weighted signals.

Example model:

reading_level = weighted score of

- vocabulary_score
- comprehension_score
- reading_speed
- completion_rate
- difficulty_tolerance

Example simplified formula:

reading_level =

0.35 * comprehension_score  
+ 0.25 * vocabulary_score  
+ 0.20 * reading_speed_score  
+ 0.20 * difficulty_tolerance_score

Values normalized to reading scale.

---

# Dynamic Difficulty Adjustment

Reading difficulty recommendations adjust automatically.

If student struggles:

recommend easier material.

If student performs strongly:

increase difficulty gradually.

---

# Reading Recommendations

The engine generates reading recommendations.

Inputs:

student_reading_level  
interest_tags  
past_books  
vocabulary_progress  

Example output:

Recommended Books

Adventure Stories (Level 4.5)  
Mythology Stories (Level 5)  
Science Stories (Level 4.8)

---

# Vocabulary Extraction Integration

When books are uploaded or scanned, extract vocabulary.

Fields extracted:

word  
frequency  
difficulty  
synonyms  
meaning  

Vocabulary lists feed the Vocabulary Engine.

Students practice words encountered in books.

---

# Parent Insights

Parents see:

- child reading level
- books completed
- vocabulary growth
- reading streak
- reading recommendations

Example dashboard:

Reading Level: Grade 5.2  
Books Completed: 12  
Vocabulary Growth: +340 words  
Reading Streak: 21 days

---

# Teacher Insights

Teachers see:

class reading distribution.

Example:

Grade 5 Class

Level 3 → 2 students  
Level 4 → 8 students  
Level 5 → 10 students  
Level 6 → 5 students

Teachers can identify students needing support.

---

# Institutional Insights

Administrators see literacy analytics.

Examples:

- average reading level per grade
- reading engagement
- vocabulary growth
- reading habit trends

These insights help improve literacy programs.

---

# Data Model

Suggested tables:

reading_levels  
reading_sessions  
reading_book_difficulty  
reading_comprehension_tests  
reading_test_results  
reading_student_vocabulary  
reading_recommendations  

---

# Background Jobs

Processing jobs:

reading_level_calculator  
book_difficulty_analyzer  
vocabulary_extractor  
reading_recommendation_engine  

These jobs run periodically.

---

# Privacy Rules

Reading data is private.

Rules:

- only student, parents, teachers can view detailed reading data
- institutional reports must anonymize student identity where necessary
- reading analytics must respect RBAC rules

---

# Integration Points

This engine integrates with:

Library  
LMS  
Vocabulary Engine  
AI Tutor  
Student Profile 360  
Dashboards

---

# Success Criteria

The engine is considered successful when:

- reading levels adjust over time
- book recommendations improve reading engagement
- teachers identify struggling readers early
- vocabulary growth correlates with reading activity
- students develop consistent reading habits