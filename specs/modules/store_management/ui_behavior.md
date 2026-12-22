# Procurement and inventory

Operations > Procurement & Inventory uses the PROCUREMENT flag and procurement.view.
Single institution and campus selections default automatically. Search purchase
orders, inventory or receipts and issues; each page shows 25 records.

1. procurement.manage adds products with a unique campus SKU, unit and reorder
   threshold. Use a separate SKU per variant. Inventory starts at zero.
2. Submit a PO with supplier, category, purpose and up to 30 unique SKUs. Enter
   positive integer quantities and tax-inclusive unit prices. Suggestions show
   the first 25 products; type any exact campus SKU.
3. A different account with procurement.approve approves or rejects with reason.
   Print approved orders for suppliers. This does not send an order externally.
4. procurement.stock receives against an approved order. Record only accepted
   quantities; zero skips an outstanding line. Every receipt or issue needs a
   unique campus reference. Stock cannot go negative. Low stock sorts first.
5. Match one supplier invoice to one receipt for the exact accepted cost. Requires
   procurement.invoice and institution finance access (FEES_MANAGEMENT,
   fees.books.view and fees.books.manage). A rejected bill allows resubmission.
   The generated bill cannot be scheduled. Attach evidence, approve and record
   payment in Expenses & Ledgers. Do not also enter the bill manually.
6. Quantity tracking and purchase expensing only: approval posts expense, not
   receipt or issue. No inventory asset valuation or supplier bank transfers.

Bearer POST /v1/store/{schools,campuses,read,product,order,review,receive,issue,invoice}.
Use institutionId for campuses and both institutionId and campusId for other
scoped actions. Read takes tab (orders, stock, history), zero-based page and q.
Money is integer paise. Migration 112 creates store_products, store_orders,
store_lines, store_movements, store_inventory_transactions and store_invoices.
Writes are transactional, scoped and audited. Check tests/procurement.test.ts,
scripts/check-fee-payments.ts (rollback) and scripts/check-store-ui.cjs (mock Chrome).

Migration 114 adds procurement.damage (quarantine, restore and write off)
and procurement.transfer. From Inventory select Transfer to dispatch to another
active campus in this institution with matching SKU, name and unit. Only the
destination may accept and only the source may cancel while in transit. Each
action covers the whole dispatch. Stock adjustments do not post journal entries.
POST damage and dispatch take sku, ref, quantity and reason plus operation or
destination. POST accept and cancel use the transfer ref and acting campus.
Inventory search accepts raw SKU barcodes or QR codes via Scan SKU.
