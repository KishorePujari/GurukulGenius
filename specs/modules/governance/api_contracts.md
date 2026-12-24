# api contracts

Offline POST /v1/sync-telemetry/workflows accepts compliance (create) and
amend (Update or Findings) for one campus. Revalidate owner and revision
on replay. Evidence upload, renewal, submission and closure remain online.

Bearer POST /v1/governance/{schools,options,list,detail,create,update,file}. Use institutionId and optional campusId; list accepts month YYYY-MM and page. Mutations validate revision, due date, owner and evidence. Responses are not cached.
