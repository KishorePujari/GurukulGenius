# User invitations

Operations > User Invitations uses active campus records. Read requires invitations.view
or invitations.manage. Issuing, rotating and revoking require invitations.manage. Gate
USER_INVITATIONS at each scope, plus STUDENT_INVITATIONS (off by default) for students.
School launch remains independent: activation may precede launch, but sign-in cannot.

POST /v1/invitations/{options,list,issue,revoke} with Bearer authentication.
The server resolves source IDs, never a caller-supplied mobile or role. Group siblings by
campus and mobile. Revalidate eligibility at acceptance, protect existing accounts with
their password, never restore disabled profiles, and audit without credentials.
POST /v1/invitations/activate accepts invitation, mobile, existing and password.
Only the hash is used for verification. Provider delivery stores an encrypted short-lived
payload. Manual delivery returns the link secret once. Replacing a link invalidates the old
one. Account role grants are separate from staff payroll or employment records.
