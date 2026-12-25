export const sessionSql=`SELECT id, account_id, active_profile_id
     FROM auth_sessions
     WHERE access_token_hash = $1
       AND EXISTS (SELECT FROM auth_accounts a WHERE a.id=auth_sessions.account_id AND a.is_active AND NOT a.is_locked)
       AND revoked_at IS NULL
       AND expires_at > NOW()
     ORDER BY created_at DESC
     LIMIT 1`;

export const visibleInbox=`SELECT i.* FROM communication_inbox i
  JOIN communication_thread_participants p ON p.thread_id=i.thread_id AND p.profile_id=i.profile_id AND p.is_active
  JOIN communication_threads t ON t.id=i.thread_id AND t.institution_id=i.institution_id
  WHERE i.profile_id=$1 AND i.institution_id=$2 AND (t.campus_id IS NULL OR t.campus_id=ANY($3::uuid[]))`;

export const inboxSql=`WITH visible AS (${visibleInbox} AND NOT i.is_archived)
     SELECT
       COUNT(*)::int AS total_threads,
       (SELECT last_message_id FROM visible
        WHERE is_unread AND unread_count>0 AND NOT is_muted
        ORDER BY updated_at DESC,last_message_id DESC LIMIT 1) AS newest_unread,
       COUNT(*) FILTER (WHERE is_unread = TRUE AND unread_count > 0)::int AS unread_threads,
       COALESCE(SUM(unread_count), 0)::int AS unread_messages
     FROM visible`;
