# Communication & Notifications Module — Technical Spec

## Backend route surface
- `notifications.ts`
- `templates.ts`
- `recipient-preferences.ts`
- `support.ts` and `bot.ts` for assistant helpers

## Schema track
- `045` communication inbox/delivery base
- `046` reminders and SOS
- `047` templates/reports core

## Delivery model (current)
- Queue-oriented architecture foundation is present.
- Channel connectors and callbacks are partially implemented and actively evolving.
- Preference and DND controls intended to gate delivery decisions.
