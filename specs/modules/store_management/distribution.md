# School Store: internal distribution

Migration 113 adds SCHOOL_STORE and store.view, store.manage, store.distribute.
Staff: Operations > School Store. Parent and student: School Store at root.
Families have read-only access to their linked student selected in the header.
The campus and academic year must be active. All writes require a live institution.
Use Procurement & Inventory to create SKUs and receive stock first.

1. Managers create a named section kit for one academic year. Each item has a
   category (Books, Uniforms, Shoes, Accessories or Other), label, required
   quantity and alternative campus SKUs. Use distinct SKUs for each size.
2. A kit is free unless a manager with fees.plan.manage and FEES_MANAGEMENT
   sets an INR price and due date. This is a single fee per student. Paid kits
   require the same access for assignment. Charge at allocation, not at pickup.
   No payment prerequisite for handover. Use Fees for payment or cancellation.
3. Preview unassigned current students, select all or one, verify total and
   confirm. A changed class roster requires another preview. Allocation does not
   reserve stock. A kit cannot be assigned twice to the same student.
4. Hand out any subset. Select the actual size and quantity. History spans
   variants, so changing sizes cannot exceed the original allocation. Issuing
   updates stock and collection history together. Refresh after a stale screen.
5. Parents see pending, partially collected and collected quantities, history
   and a link to Fees if authorized. Generic STORE_UPDATE notifications use the
   existing queue subject to feature, policy and preference checks.

POST /v1/store/distribution/{schools,wards,options,read,create,preview,allocate,handover}
with bearer session. Send institutionId for wards/options and also campusId,
yearId for scoped operations. Families supply studentId. Read supports zero-based
page, q and optional kit. Preview and allocate use kit and optional student;
allocate requires preview version. Handover uses allocation id, version and
lines of sku and quantity. See services/distribution.ts for validation.

store_kits records section, items and optional dedicated fee plan. store_allocations
links students and invoices. store_handovers links allocations to stock movements.
Verify with tests/distribution.test.ts, scripts/check-fee-payments.ts (rollback)
and scripts/check-distribution-ui.cjs (mock browser). Stock is not reserved.

## Returns, exchanges and vendors (114)

Staff with store.returns choose a held SKU and quantity. A return reopens pickup;
an exchange substitutes another size from the same kit line in one transaction.
Damaged returns go to quarantine. Neither action alters the invoice. Use Fees
separately for any agreed adjustment. POST return adds sku, quantity, optional
replacement, damaged and reason to the allocation id and history version.

Use a separate central account and active campus STAFF profile with only the
primary VENDOR role (store.view and store.fulfil). Never share an admin login.
With store.vendors, School Store > Vendors assigns one existing vendor profile
per kit, replaces it or revokes it (POST vendor with kit and vendor UUID or null).
Access is checked for each read and handover. Vendors distribute school stock
for assigned kits only; they do not manage procurement, returns or fees.

Scan admission numbers for search or raw SKU values for handover. On supported
secure web origins the Camera option uses BarcodeDetector locally. Otherwise
use a keyboard scanner or typed code. Scanning never posts a transaction.
