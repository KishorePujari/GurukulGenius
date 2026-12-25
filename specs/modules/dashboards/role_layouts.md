# Phase 76: dashboard layouts

## Phase 106: restoring a mobile dashboard

POST landing accepts X-GG-Rows: d1 optionally followed by three comma-separated
SHA-256 hex hashes for layout, widget values and periods. A version 1 response
uses null for matching sections. Digest input is UTF-8 JSON.stringify of
[1, [institutionId, profileId, requestedCampusOrEmpty, studentOrEmpty], serverTime, hashes].
Hashes detect corruption, not server impersonation. Production requires the trusted
HTTPS gateway; the native store protects local records. The client checks scope,
timestamp order, layout constraints and digest before rendering. Only a successfully
rendered candidate replaces the saved model. Never use a rejected version to grant
access. An access denial removes the requested snapshot rather than rolling back.

Snapshot keys include session, institution, profile, role, profile campus, selected
campus, child and read epoch. Restore the newest valid copy within eight hours only
after navigation authorization. Hide yesterday's metrics and periods after midnight.
Assignments, personalization edits and live analytics require connectivity.

Migration 183 separates personal choices across authorized campuses on the same profile. Landing and personal requests resolve the selected campus or linked child's campus before looking up the layout.

Dashboard is the landing screen. Top Tasks, Notifications, Profile and Guru remain independent. A role template supplies ordered widget and destination keys. Users may hide and reorder widgets, choose personal shortcuts and reset. Managers open Dashboard > Assign dashboards to select a role, institution or campus, configure a template and save or remove its override. Preview lists requested keys, never another user's data.

POST /v1/dashboard/{landing,personal,assignments,assign} with bearer, institutionId and profileId. Landing accepts a linked studentId. Personal accepts layout or null and revision. Assign accepts active roleCode, nullable campusId and layout or null. No custom HTML, SQL, links or permissions. Dashboard view or manage is required. Assignments require dashboard.manage and leadership scope. Campus administrators manage only authorized campuses. Audit all changes.

Migration 182 stores one override per school/role/scope and personal choices per profile. Priority: active profile campus > institution > built-in role. A changed assignment invalidates earlier personal choices. Recheck capabilities, role, ownership and permissions at read time. A personal preference cannot add a removed widget. Report cards summarize only the active campus or linked child. Missing data is not zero. Use cached shared counts, not cached access decisions.

Test: restricted roles never load management analytics. Disabled destinations disappear. Cross-tenant writes fail. Check override, reorder, revision conflicts and reset at phone and desktop widths.
