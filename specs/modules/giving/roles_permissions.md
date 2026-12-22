# roles permissions

Only scoped giving managers with fees.collect can publish or revoke. Publishing also requires active Giving and Fees, an open campaign and a payment route. Anonymous requests use the public campaign code; a separate private capability controls receipt access and cancellation, never staff access.

Collection access plus fees.refund for full refund requests and offline payout recording, fees.reconcile for payment rechecks and fees.refund.approve for independent approval, rejection and gateway refund retries. Changing profiles cannot enable self-approval.

Approved alumni can pay and retrieve their own receipts. Managers need collection access for payment links and receipts. Online checkout also requires Fees enabled. Existing intents reconcile under their original merchant even after routing changes.

GIVING and giving.view required. Approved alumni with alumni.view may pledge and see only their contributions. Leadership and alumni coordinators with giving.manage maintain donors, campaigns and outcomes. Receipt recording also requires fees.collect. Scholarship requests require fees.discount.request and Fees enabled. Demo is read only.
