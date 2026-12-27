# Circular Acceptance Criteria

- circular can be created and published
- targeted audience receives it
- on publish, notification deliveries are created for all resolved recipients (in-app mandatory; other channels as per capability, preference, and policy)
- read tracking works
- acknowledgement works
- structured responses work
- consent submission works
- poll and registration options work
- compliance dashboard shows pending and overdue status
- reminders can be sent
- analytics and reports are available
- audit trail is maintained

## MVP-25 regressions
- Two eligible guardians count once per targeted student; reading does not imply acknowledgement or consent. A sibling stays pending.
- The other guardian cannot overwrite the first response. Two-guardian consent tracks two distinct account decisions when explicitly requested.
- Anonymous choice results contain totals only, with participation tracked separately. A withdrawn circular is no longer accessible to recipients.
- Scheduling publishes once via the notification worker. Verify real device delivery separately.
- Offline family acknowledgements use the saved workspace child, not the online selector. A missing or changed workspace must prevent queuing.
