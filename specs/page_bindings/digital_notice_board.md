# Digital Notice Board Page Bindings

## Capability
DIGITAL_NOTICE_BOARD

---

## Page: Notice Feed

route: /notice-board

view_feature: notice.view

navigation:
- group: Communication
- label: Notice Board

actions:
- open_notice → notice.view → show
- filter_notice → notice.view → show

roles:
- all roles → view based on audience

demo:
- visible: true
- interactive: true
- write_blocked: true

---

## Page: Create Notice

route: /notice-board/create

view_feature: notice.create

navigation:
- group: Communication
- label: Create Notice

actions:
- create_notice → notice.create → hide

roles:
- ADMIN → full
- TEACHER → partial

demo:
- visible: true
- interactive: false
- write_blocked: true

---

## Page: Notice Detail

route: /notice-board/:id

view_feature: notice.view

actions:
- acknowledge → notice.acknowledge → show

roles:
- all allowed users

---

## Page: Display Mode

route: /notice-board/display

view_feature: notice.view

navigation:
- hidden_from_sidebar: true

roles:
- public display screen