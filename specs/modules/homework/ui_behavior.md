# Homework UI Behavior

## Compact teacher editor (up to 760 CSS pixels)
Show today's lesson picker only for eligible lessons. Pair course and section;
place title and description before advanced settings, language and attachments.
Keep draft, publish and close controls outside the scrolling form.

## Feed
- card layout
- status badges:
  - pending
  - submitted
  - evaluated
- language badge is shown on manage/teacher feed where needed

Institution selector behavior:
- if accessible institution count = 1, auto-select and hide selector
- if accessible institution count > 1, show selector

## Parent Feed
- dedicated parent/student page (`/homework_parent`)
- ward selection is handled globally in top header via shared ward switcher
- on page, show active ward summary (name/admission/class/section) as heading card
- no page-level filters for parent/student
- grouped by due date (day-wise) in immediate priority order:
  - today
  - tomorrow
  - upcoming (nearest first)
  - overdue
- parent-friendly concise cards; no create/edit controls
- open detail action on each card
- does not show internal authoring controls/metadata not needed by parents
- feed is not restricted to submitted-only; assigned published homework is shown
- do not show language code badge in parent cards
- remove technical counters/text not useful for parents (for example, raw item count status lines)
- dark + classic visual treatment:
  - use subtle tinted day-group backgrounds (today/tomorrow/overdue) instead of bright glow blocks
  - keep `Open Details` as dark-surface action button (avoid white pill contrast breaks)
  - ward detail secondary chip must follow dark surface tokens (not white)
  - preserve stronger premium glow only for dark + wow mode

## Role-aware Filtering on `/homework_parent`
- For `COMPANY_CEO`, `COMPANY_ASSOCIATE`, `CHAIRMAN_FOUNDER`, `SUPER_ADMIN`:
  - show campus, class, section, subject filters
- For all other non-parent/student roles:
  - hide campus selector and force active profile campus in background
  - show class, section, subject filters

Filter dependency behavior:
- campus change -> refresh class options for selected campus scope
- class/course change -> refresh section options for selected class within campus scope
- section options must not include unrelated sections from other classes

---

## Create/Edit Modal (`/manage_homework`)

- primary editing experience is a modal from Manage Homework page
- top core block: campus/course/section/subject/due datetime
- `Advanced Options` accordion appears above title/description block
- Set a deadline starts off. When enabled suggest tomorrow, adjusted to a working day if configured. Preserve existing deadlines and private draft choices.
- `Advanced Options` is collapsible with inline summary
- `Language & Typing` is a separate collapsible group under Advanced and above description
- when script language is `en-IN`:
  - hide `Secondary Language`
  - hide `Input Mode`
  - hide `Suggestion Helper`
- action buttons:
  - `Save Draft` (stores draft)
  - `Publish` (stores published)
  - `Close`
- no separate status field in modal form

---

## Submission
- simple upload UI
- preview before submit
- multilingual input support:
  - native script mode (default)
  - phonetic transliteration mode (optional helper)
- transliteration suggestions:
  - top suggestions below active input
  - `Space` accepts primary suggestion
  - arrow keys + Enter select alternatives
  - click/selection must preserve all existing newlines in description textarea
  - only current token is replaced; surrounding text must remain unchanged
- submission mode segmented control:
  - `File`
  - `Text`
  - `Both`
- show late indicator before final submit when due time is crossed
- show previous attempts with timestamp and status
- disable submit controls when homework status is `CLOSED`/`ARCHIVED`

---

## Evaluation
- quick grading UI
- bulk grading support
- sticky table header for large submission list
- inline field-level validation for marks
- unsaved changes warning before leaving page
- optimistic row update with rollback on API failure
- evaluator sees latest submission attempt first

---

## Mobile
- swipe actions
- quick submit
- rely on device native keyboard for language typing by default
- camera capture button for attachments
- transliteration helper available as explicit toggle (default on for non-English script language)
- submission form actions pinned at bottom for one-thumb usage
- evaluation on mobile uses card stack instead of wide table

---

## Homework Editor Language UX

- Show toolbar above title/description:
  - `Script Language` dropdown
  - `Secondary Language` dropdown
  - `Typing Mode` toggle (`Native` / `Phonetic`)
- Do not auto-convert existing native-script text when mode changes
- Show non-blocking warning if selected language and script do not match expected script ratio
- Preserve raw unicode exactly as typed
- preserve multiline formatting in description (line breaks must survive suggestion selection and blur)
- after suggestion selection, focus should return to same editor field and caret flow should continue naturally
- suggestion selection must only update when user explicitly picks a suggestion
