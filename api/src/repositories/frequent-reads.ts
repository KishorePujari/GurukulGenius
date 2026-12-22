export const sessionSql=`SELECT id, account_id, active_profile_id
     FROM auth_sessions
     WHERE access_token_hash = $1
       AND EXISTS (SELECT FROM auth_accounts a WHERE a.id=auth_sessions.account_id AND a.is_active AND NOT a.is_locked)
       AND revoked_at IS NULL
       AND expires_at > NOW()
     ORDER BY created_at DESC
     LIMIT 1`;

export const inboxSql=`SELECT
       COUNT(*)::int AS total_threads,
       (SELECT last_message_id FROM communication_inbox
        WHERE profile_id=$1::uuid AND institution_id=$2::uuid AND NOT is_archived
          AND is_unread AND unread_count>0 AND NOT is_muted
        ORDER BY updated_at DESC,last_message_id DESC LIMIT 1) AS newest_unread,
       COUNT(*) FILTER (WHERE is_unread = TRUE AND unread_count > 0)::int AS unread_threads,
       COALESCE(SUM(unread_count), 0)::int AS unread_messages
     FROM communication_inbox
     WHERE profile_id = $1::uuid
       AND institution_id = $2::uuid
       AND is_archived = FALSE`;
