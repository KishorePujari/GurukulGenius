# Digital Notice Board Page Bindings

## Capability
DIGITAL_NOTICE_BOARD

---

## Page: Notice Feed

route: notice_board.html

view_feature: noticeboard.view or noticeboard.manage

navigation:
- group: Main menu
- label: Notice Board

actions:
- open_notice → noticeboard.view → show
- filter_notice → noticeboard.view → show

roles:
- all roles → view based on audience

demo:
- visible: true
- interactive: true
- write_blocked: true

---

## Page: Create Notice

route: manage_notice_board.html

view_feature: noticeboard.manage

navigation:
- group: Communication
- label: Manage Notice Board

actions:
- create_notice → noticeboard.manage → hide

roles:
- Authorized managers: campus or institution scope
- TEACHER with management permission: own notices for assigned sections only

demo:
- visible: true
- interactive: false
- write_blocked: true

---

## Page: Notice Detail

route: notice_board.html (inline detail)

view_feature: noticeboard.view

actions:
- acknowledge → noticeboard.view → show

roles:
- all allowed users

---

## Page: Display Mode

route: /notice-board/display

view_feature: noticeboard.view

navigation:
- hidden_from_sidebar: true

roles:
- public display screen
