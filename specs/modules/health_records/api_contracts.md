# School health: api contracts

Bearer POST /v1/school-health/{schools,wards,options,search,chart,reveal,profile,visit,close,order,consent,revoke,dose,cancel}. Chart actions require institutionId, campusId and studentId; mutations require current version. Return 403 for denied scope, 409 for stale chart.
