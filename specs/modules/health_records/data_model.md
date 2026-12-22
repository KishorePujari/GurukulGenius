# School health: data model

Encrypted school_health_events scoped to institution, campus and student; immutable references link visits and orders. Student admission intake remains a separate source. Protect and back up HEALTH_RECORD_SECRET (at least 32 random characters) before use.
