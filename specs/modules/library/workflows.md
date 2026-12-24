# Library Module Workflows

Prepare a copy and borrower search or an issued/overdue page. Issue, renewal
and return requests are provisional; effective dates and fines are calculated
at server processing. Settlements and waivers require connectivity.

## 1. Catalog Creation Workflow
1. Librarian/admin opens catalog screen.
2. Creates catalog item with bibliographic metadata.
3. Saves item.
4. Adds one or more physical copies or digital resource links.
5. Item becomes discoverable.

---

## 2. Copy Inventory Workflow
1. User opens copy inventory for a catalog item.
2. Adds physical copies with barcode/RFID/location.
3. Saves copy records.
4. Copies become available for circulation.

---

## 3. Issue Workflow
1. Librarian searches borrower.
2. Searches/scans available copy.
3. System validates borrowing limits and borrower eligibility.
4. Issue record is created.
5. Due date is generated using policy.
6. Copy status becomes issued.

---

## 4. Return Workflow
1. Librarian scans or selects issued copy.
2. System loads issue record.
3. Return is recorded.
4. Overdue and fine are computed if applicable.
5. Copy status becomes available or reserved for next borrower.
6. Issue history is preserved.

---

## 5. Renewal Workflow
1. Librarian selects issued copy.
2. System validates renewal limit and reservation conflict.
3. Due date is extended if allowed.
4. Renewal history is recorded.

---

## 6. Reservation Workflow
1. Borrower reserves unavailable book.
2. Reservation queue entry is created.
3. When a copy becomes available, next borrower is eligible.
4. Notification can be triggered if enabled.

---

## 7. Fine Workflow
1. System detects overdue return.
2. Fine is computed based on policy.
3. Fine is recorded.
4. Payment or waiver can be processed where policy allows.

---

## 8. Digital Access Workflow
1. User opens digital library.
2. Selects permitted digital resource.
3. Resource is opened or downloaded according to policy.
4. Reading activity may be recorded.

---

## 9. Reading Intelligence Workflow
1. Student reads digital or tracked reading material.
2. System records reading progress.
3. Reading and vocabulary signals are updated.
4. Recommendations may be refreshed.
