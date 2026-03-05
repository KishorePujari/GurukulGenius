# Notification UI Spec (MVP)

## Primary Screens
1. Templates Manager
- Create/edit template
- Channel selector
- Language selector
- Variable list and preview

2. Compose Message
- Single or segmented send
- Role/campus/profile filters
- Channel selection and fallback order
- Priority + deep link + schedule

3. Broadcast Console
- Target filters
- Schedule/recurrence
- Delivery progress and errors

4. Reports Dashboard
- Date/channel/status filters
- Delivered/failed/ack summary
- Drilldown by notification

5. Recipient Preferences
- Channel opt-in/out
- Channel order preferences
- DND window

6. Circular Acknowledgement
- Recipient-side acknowledge button
- Admin ack report (pending/acked/rejected)

## Existing Implementation Mapping
- Current combined page: `web/notifications_communication.html` + `web/notifications_communication.js`
- Includes compose, reminder rules, SOS, inbox/thread interactions.
- Next increment should add full template CRUD + report dashboard + preference manager widgets in same page or split pages.
