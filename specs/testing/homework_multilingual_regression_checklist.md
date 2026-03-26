# Homework Multilingual Regression Checklist

## Scope

Validate multilingual typing and transliteration behavior in Homework create/edit flows.

Pages:
- `/manage_homework` (Add/Modify dialog)
- `/homework_parent` (read-only rendering sanity)

Fields:
- `Title`
- `Description` (multiline critical)

---

## Preconditions

- User has `homework.create` permission.
- Homework modal opens successfully.
- `Script Language` is available.
- `Input Mode` is set to `Phonetic Transliteration`.
- `Suggestion Helper` is `On`.

---

## P0 Critical Cases

### 1) Multiline preservation on suggestion select
1. In `Description`, type a roman word, press `Enter`.
2. Type a second roman word, press `Enter`.
3. Type a third roman token (same language mode), click one suggestion.

Expected:
- First two line breaks remain intact.
- Only the third token is replaced.
- No full-text flattening to one line.

### 2) No destructive first-click behavior
1. Prepare multiline description text.
2. Type roman token at end of line and click suggestion once.

Expected:
- First click inserts/replaces token directly.
- No intermediate “collapse to single line English text” state.

### 3) Token-scoped replacement only
1. Type mixed text with native script and roman token nearby.
2. Select suggestion for roman token.

Expected:
- Only active roman token changes.
- Existing Kannada/Hindi/Telugu content is untouched.
- Adjacent punctuation/spacing/newlines remain unchanged.

### 4) Focus continuity
1. Click suggestion chip.

Expected:
- Focus returns to same field (`Title` or `Description`).
- Typing can continue immediately from expected caret flow.

---

## Functional Cases

### 5) Script/language combinations
Repeat basic suggestion typing for:
- Kannada (`kn-IN`)
- Telugu (`te-IN`)
- Hindi (`hi-IN`)

Expected:
- Suggestions appear.
- Selected suggestion inserts expected script text.
- Save works with Unicode content.

### 6) Mode toggle safety
1. Enter native script text.
2. Toggle `Input Mode` between `Native` and `Phonetic`.

Expected:
- Existing text is never auto-rewritten.
- Only future typing behavior changes.

### 7) Helper toggle safety
1. With text present, toggle `Suggestion Helper` off and on.

Expected:
- Existing text remains unchanged.
- Suggestions hidden when off, visible when on.

### 8) Attachments + multilingual coexistence
1. Enter multiline multilingual description.
2. Add attachment(s).
3. Save.

Expected:
- Description persists exactly (including line breaks).
- Attachments persist.

---

## Negative Cases

### 9) Empty suggestion path
1. Type token with no suggestion match.

Expected:
- No destructive edits.
- Text remains as typed.

### 10) Rapid click/keyboard interaction
1. Type token.
2. Use arrow keys + Enter quickly, then click suggestion quickly.

Expected:
- No duplication/corruption.
- No newline loss.

---

## Regression Markers

Mark as regression if any of these occur:
- multiline text becomes single line after suggestion interaction
- first click mutates unrelated lines
- second click replaces previously converted script text
- caret jumps to unexpected section of content

---

## Pass Criteria

- All P0 critical cases pass on desktop.
- At least one mobile/tablet sanity run passes for multiline + suggestion insert.
- Saved homework detail renders exact multiline Unicode text.
