# api contracts

Authenticated Giving actions use scoped campaign id. create accepts restriction (expense category). expense takes category, vendor, bill, purpose and amount in paise; grant replaces vendor/category with student UUID from students search. reviewSpend takes billId, decision and reason; paySpend takes billId, method, reference and amount. certify issues a snapshot. certificate returns PDF by certificate UUID. Guest impact and certificate require institutionId and private key; certificate also takes certificate UUID.

POST /v1/giving/publish {institutionId,campusId,id,monthly} or unpublish. Public gateway POST /v1/public-giving/campaign {institutionId,code}; start adds key (64 random hex characters), consent:true, mode, amount in paise, cycles (1,3,6,12) and sponsorship organization/terms. status and cancel require institutionId and key. pdf also requires the corresponding pledge UUID.

POST /v1/giving/{refund,recheck} with campaign id, pledgeId and reason. approve, reject and retry take id and control. payout also takes reference. pdf returns application/pdf with receipt permissions. Receipt and PDF links may omit campaign id; the server resolves the scoped pledge.

POST /v1/giving/{checkout,check,receipt} with bearer session, institutionId, campusId, id (campaign), pledgeId. Checkout returns status, mode and optional hosted URL. Check never creates a link. Receipt returns a scoped snapshot. Signed fee callbacks only wake verification.

Manager donor directory: donors accepts q and page. contributions takes a donor id and page. Lists are paged at 20 records; invoice searches use the Fees page size of 25.

POST /v1/giving/{schools,options,list,detail,create,donor,pledge,cancel,receive,close,impact,invoices,award}. Bearer session, institutionId and campusId. Use id for campaign and pledgeId for settlement. The award operation submits a fee request in the same transaction.
