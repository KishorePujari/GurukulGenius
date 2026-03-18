# Communication Module Roles and Permissions

## Company Roles

### COMPANY_CEO / COMPANY_ASSOCIATE
Can:
- view communication module status across institutions
- support and troubleshoot communication setup
- view delivery health where authorized

Cannot:
- perform institution messaging unless explicitly allowed

---

## Institution Leadership

### CHAIRMAN_FOUNDER
Can:
- view communication summary dashboards
- review broadcast outcomes
- review acknowledgement compliance

### SUPER_ADMIN
Can:
- manage templates
- send broadcasts
- send direct communications
- manage reminder rules
- manage notification policies where permitted
- review delivery reports
- review circular acknowledgement status
- trigger SOS if allowed

### CAMPUS_ADMIN
Can:
- send campus broadcasts
- manage campus reminder rules
- review campus communication reports
- review acknowledgements
- trigger SOS if allowed

### PRINCIPAL / VICE_PRINCIPAL
Can:
- send academic/admin communications
- send circulars
- review acknowledgement status
- manage selected reminders
- review class/teacher communication insights
- trigger SOS if allowed

---

## Academic Roles

### TEACHER
Can:
- send class/section-targeted messages
- send homework-related communications
- participate in direct threads
- view inbox
- review class circular acknowledgements if allowed
- trigger SOS if policy allows

Cannot:
- manage institution-wide templates unless explicitly granted
- send unrestricted institution-wide broadcasts

---

## Parent / Student Roles

### PARENT
Can:
- view inbox
- receive broadcasts and reminders
- participate in permitted direct threads
- configure preferences (if editable)
- acknowledge circulars
- receive SOS / urgent notifications
- view ward-related communication history

### STUDENT
Can:
- view inbox
- receive student-targeted messages
- acknowledge circulars where applicable
- participate in allowed thread types

---

## Operational Roles

### SECURITY / FRONT DESK / DRIVER / HOSTEL_WARDEN / HR
Can:
- receive role-targeted communication
- participate in operational threads relevant to their role
- trigger or respond to urgent workflows if allowed

---

# Suggested Permission Codes

communication.view
communication.send
communication.broadcast.send
communication.template.manage
communication.reminder.manage
communication.preference.manage
communication.circular.ack.review
communication.sos.send
notifications.manage
notifications.report.view
notifications.report.export