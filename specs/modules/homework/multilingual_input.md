# Homework Multilingual Input Spec

## Goal

Enable teachers/students to write homework content in Indian languages without friction, while preserving exact unicode text and supporting optional phonetic typing.

## Input Modes

1. Native Script (default)
- user types directly using device/OS keyboard language
- no conversion applied by application

2. Phonetic Transliteration (optional helper)
- user types Latin characters
- suggestion engine proposes target-script words
- accepted suggestion inserted into input

## Editor Controls

- `Primary Language` (required)
- `Secondary Language` (optional)
- `Typing Mode`:
  - Native
  - Phonetic
- `Typing Helper` toggle (show/hide suggestion strip)

## Keyboard/Interaction Rules

- `Space`: accept top transliteration suggestion (when strip active)
- `Arrow Up/Down`: navigate suggestions
- `Enter`: choose active suggestion
- `Esc`: close suggestion strip
- switching mode must not rewrite existing text
- selecting a suggestion must replace only the active roman token near caret
- selecting a suggestion must not flatten/merge existing line breaks in textarea content
- suggestion click must not trigger destructive blur normalization before insertion

## Mobile Rules

- default to Native mode
- show camera action for image capture
- transliteration helper is opt-in and off by default

## Offline Behavior

- native input always works
- if transliteration service unavailable/offline:
  - keep typing uninterrupted
  - show non-blocking hint: "Phonetic suggestions unavailable offline"

## Script Validation Hint (Non-blocking)

- when selected language and typed script mismatch significantly:
  - show warning only
  - do not block save
  - example: selected `kn-IN`, mostly Latin script detected

## Data Contract

- persist:
  - `content_language_code`
  - `secondary_language_code` (nullable)
- persist title/description as raw unicode
- no lossy transliteration storage
- preserve multiline formatting exactly as user entered in textarea fields

## Security/Privacy

- transliteration helper must process only active text field content
- never include sensitive IDs in helper logs
- audit only high-level events (mode toggled / save), not keystrokes
