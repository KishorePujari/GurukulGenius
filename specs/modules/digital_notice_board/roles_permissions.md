# Digital Notice Board Roles & Permissions

## Admin / Super Admin
- create notice
- edit notice
- publish notice
- archive notice
- view analytics

## Teacher
- create class-level notices
- view notices

## Parent / Student
- view notices
- acknowledge notices

## Implemented permissions (MVP-26)

- DIGITAL_NOTICE_BOARD must be enabled. No additional role grants.
- noticeboard.view or noticeboard.manage: read and acknowledge addressed publications in scope.
- noticeboard.manage: author and track within scope. Teachers manage their own assigned-section notices only. Campus managers cannot edit or inspect institution-wide tracking.
