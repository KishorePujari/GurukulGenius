import test from 'node:test';
import assert from 'node:assert/strict';
import {offlineLayout, type Layout} from '../src/services/dashboard.js';
import type {Client} from '../src/repositories/people-import.js';

function home(roleCode:string,permissions:string[],disabled:string[]=[],personal:Layout|null=null){
  const client={query:async()=>({rows:[{personal,layout:null}]})} as unknown as Client;
  return offlineLayout(client,{
    accountId:'account',tenantId:'school',campusId:'site',allowedCampusIds:['site'],
    profileId:'profile',roleCode,roleCodes:[roleCode],permissions:['dashboard.view',...permissions],
    isCompanyRole:false,isInstitutionAdminRole:false,disabledFeatures:new Set(disabled)
  });
}

test('default dashboard separates family leave requests from classroom review',async()=>{
  const permissions=['attendance.manage','homework.manage','fees.view'];
  assert.deepEqual((await home('PARENT',permissions))?.actions,
    ['homework_parent','attendance_parent','leaves_root','fees_collections']);
  assert.deepEqual((await home('TEACHER',permissions))?.actions,
    ['attendance_take','manage_homework','attendance_leaves']);
  assert.deepEqual((await home('TEACHER',['attendance.view']))?.actions,[]);
  assert.deepEqual((await home('DRIVER',[...permissions,'transport.view']))?.actions,['transport']);
});

test('personal shortcuts keep their order but cannot restore disabled or out-of-role screens',async()=>{
  const saved={actions:['attendance_leaves','leaves_root','homework_parent','attendance_parent'],widgets:[]};
  assert.deepEqual((await home('PARENT',['attendance.manage','homework.view'],['ATTENDANCE_LEAVES'],saved))?.actions,
    ['homework_parent','attendance_parent']);
  assert.deepEqual((await home('PARENT',['homework.view'],[],saved))?.actions,['homework_parent']);
});
