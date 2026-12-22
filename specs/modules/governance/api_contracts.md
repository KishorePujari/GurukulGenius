# api contracts

Bearer POST /v1/governance/{schools,options,list,detail,create,update,file}. Use institutionId and optional campusId; list accepts month YYYY-MM and page. Mutations validate revision, due date, owner and evidence. Responses are not cached.
