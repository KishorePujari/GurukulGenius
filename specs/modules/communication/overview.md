# Communication Module Overview

See also: `specs/modules/communication/circulars_notice_boundary.md`

The Communication module provides unified messaging, alerts, reminders, broadcasts, and acknowledgement flows for the Gurukul Genius platform.

This module is responsible for:

- in-app messaging
- inbox and thread communication
- broadcast messaging
- template-driven notifications
- recipient preferences
- reminder rules
- SOS / urgent communication
- delivery tracking
- communication reports

It supports communication across:

- company support roles
- institution leadership
- teachers
- parents
- students
- operational users

This module integrates with:

- notification architecture
- attendance
- fees
- homework / LMS
- transport
- visitor / safety
- reporting framework

---

# Core Concepts

## Communication Thread
A conversation or grouped communication unit.

## Broadcast
A one-to-many message sent to a targeted audience.

## Template
A reusable content definition for notifications and structured messages.

## Reminder Rule
A scheduled communication trigger tied to a business workflow.

## Recipient Preferences
Per-user notification opt-in, channel order, and DND controls.

## Circular Acknowledgement
Handled by the dedicated **Circulars** domain module. Communication module provides shared delivery channels, inbox surfaces, and reminder plumbing used by Circulars.

---

# Key Rules

- in-app inbox is the baseline delivery method
- external channels are layered on top of in-app
- all communication is tenant-scoped
- delivery must be queue-based
- templates and reminders must respect policy precedence
- urgent/SOS flows must be auditable
