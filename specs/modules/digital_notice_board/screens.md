# Digital Notice Board Screens

## 1. Notice Feed

Route: /notice-board

- card-based layout
- pinned notices on top
- filter by type, date, priority
- search

---

## 2. Create Notice

Route: /notice-board/create

Fields:
- title
- type
- content
- audience
- attachments
- publish date/time
- expiry date/time
- acknowledgement required
- priority

---

## 3. Notice Detail

Route: /notice-board/:id

- full content
- attachments preview
- read count
- acknowledgement button (if required)

---

## 4. Display Mode

Route: /notice-board/display

- fullscreen mode
- auto rotation
- animation transitions
- highlights:
  - announcements
  - events
  - birthdays (optional)
  - urgent alerts

---

## 5. Notice Analytics

Route: /notice-board/analytics

- total sent
- read percentage
- acknowledgement percentage
- unread users

---

## 6. Manage Notices

Route: /notice-board/manage

- edit notice
- delete notice
- publish/unpublish
- duplicate notice