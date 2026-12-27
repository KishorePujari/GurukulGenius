# Circular Screens

## 1. Circular Feed
/circulars

Shows:
- active circulars
- pending actions
- overdue responses
- filters:
  - all
  - info
  - acknowledgement pending
  - consent pending
  - response submitted
  - overdue

---

## 2. Create Circular
/circulars/create

Fields:
- title
- content
- audience
- attachments
- circular type
- due date
- response mode
- response options
- acknowledgement required
- payment required
- reminder settings

---

## 3. Circular Detail
/circulars/:id

Shows:
- full content
- attachments
- response area
- acknowledgement button
- due date
- submission status
- compliance summary

Response block varies by type:
- ACKNOWLEDGE
- YES / NO
- option selection
- free text
- quantity
- consent

---

## 4. Compliance Dashboard
/circulars/compliance

Shows:
- total issued
- delivered %
- read %
- acknowledgement %
- response %
- overdue users
- pending users by class/role

---

## 5. Circular Analytics
/circulars/analytics

Shows:
- delivery stats
- read stats
- response completion
- most ignored circulars
- reminder effectiveness

---

## 6. Manage Circulars
/circulars/manage

Actions:
- edit draft
- publish
- unpublish
- duplicate
- archive
- send reminder

---

## 7. Response Summary
/circulars/:id/responses

Shows:
- user-wise status
- submitted response
- pending response
- export list
- response grouping

Examples:
- trip yes/no summary
- class photo interested/not interested
- workshop option distribution

## MVP-25 navigation
One Circulars entry opens Received. Authorized managers also see Sent, Drafts, Approval, Scheduled and Reports. Tracking reuses the existing detail page. New circular and Copy reuse the management editor. Private title and message drafts never restore an audience automatically.
