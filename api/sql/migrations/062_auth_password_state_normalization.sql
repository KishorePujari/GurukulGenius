UPDATE auth_accounts
SET password_state = 'DEFAULT_ASSIGNED'
WHERE password_state = 'INSTITUTION_DEFAULT';

UPDATE auth_accounts
SET force_password_change_reason = 'INSTITUTION_SETUP_DEFAULT_PASSWORD'
WHERE force_password_change_reason = 'INSTITUTION_DEFAULT_PASSWORD';
