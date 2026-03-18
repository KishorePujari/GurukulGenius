# Guru Shell Integration

This document defines how Guru integrates with the shared shell and page system.

The goal is to ensure Guru feels like:
- a native part of the product
- globally accessible
- context-aware
- consistent across roles and screens

The current shell already includes bot/Guru nudge and launcher patterns that should be preserved and extended. :contentReference[oaicite:10]{index=10}

---

# 1. Global Access

Guru should be reachable from:
- top bar search/help area
- floating launcher
- Dashboard workspace
- contextual hints or nudges
- mobile bottom nav where applicable

---

# 2. Shell-Owned Entry Points

Guru launchers in the shell should remain the primary reusable access pattern.

Pages may:
- trigger Guru
- pass context to Guru
- open Guru with suggested prompts

Pages should not:
- create disconnected assistant experiences
- break the shared Guru tone or interaction model

---

# 3. Context Passing

Pages should be able to pass:
- current module
- current entity
- current filters
- current role
- current error/empty state context

Examples:
- attendance page -> “Help me take attendance”
- finance dashboard -> “Explain this expense spike”
- student profile -> “Suggest support for this student”

---

# 4. Nudge Behavior

The existing shell nudge/banner approach can be expanded for:
- first-time help
- contextual support
- onboarding prompts
- demo guidance

Rules:
- nudges should be useful, not noisy
- only one strong nudge at a time
- respect dismissal state where appropriate

---

# 5. Guru + Demo Mode

In demo mode:
- Guru should still work
- Guru should prefer guided showcase prompts
- write/destructive requests should respect demo restrictions
- Guru can become a conversion helper

Examples:
- “Show me how attendance works”
- “What can this system do for my school?”
- “Create my school” -> routes to onboarding CTA

---

# 6. Non-Negotiable Rules

- Guru remains globally available
- shell entry points stay primary
- contextual module pages may enrich Guru, not replace it
- Guru must remain role-aware and demo-aware