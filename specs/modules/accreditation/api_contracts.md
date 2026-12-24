# api contracts

Mobile clients can POST campus-scoped cycle, indicator and assessment items
to /v1/sync-telemetry/workflows. Each item carries requestId, recorded and
campusId. Existing cycles require id and revision. A stale revision requires
review (409). Evidence and stage decisions are online only.

Bearer POST /v1/accreditation/{schools,options,list,detail,create,indicator,assess,decide,file,evidence}. Send institutionId, optional campusId, cycle id and revision for changes. Assessment scores and targets are whole percentages. Evidence uses GOVERNANCE_DOCUMENT_SECRET for new files. No browser caching.
