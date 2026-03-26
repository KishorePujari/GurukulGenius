# Students Module Acceptance Criteria

This module is complete when:

1. authorized users can create students under valid institution/campus scope.
2. student academic mapping links to valid academic year + course + section.
3. parent/guardian relationships are captured and maintained inside student create/edit flow.
4. sensitive student data is stored separately and access is permission protected.
5. student health, behavior, and document records are manageable by authorized roles.
6. bulk student import supports validation, preview, and job tracking.
7. promotion workflow updates academic mapping and writes lifecycle history.
8. transfer/TC workflow updates lifecycle state and records audit history.
9. all APIs enforce tenant isolation.
10. all APIs enforce RBAC permissions.
11. sensitive reads and writes are audited.
12. student list/profile works across desktop/tablet/mobile.
13. historical lifecycle and academic movement remain queryable.
14. student create/edit fields follow effective policy hierarchy: software -> institution -> board.
15. institution selector auto-hides when only one institution is available to user.
16. software-level student field policy screen is available only to company roles.
17. institution-level student field policy override screen supports scoped override and audit logging.
18. board-aware policy mappings are applied correctly in effective policy response.
