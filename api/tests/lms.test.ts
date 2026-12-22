import test from 'node:test';
import assert from 'node:assert/strict';
import {grade,question,rights,material} from '../src/services/lms.js';
import {mastery,choose} from '../src/services/learning-path.js';
import type {TenantAccessProfile} from '../src/services/tenant-access-service.js';

const q=question.parse({topic:'Shapes',prompt:'Triangle sides?',kind:'Assessment',difficulty:'Standard',choices:['3','4'],correct:0});
test('Topic evidence resets per diagnostic and counts a repeated prompt only once',()=>{
  const e={topic:' Shapes ',prompt:'Sides',kind:'Practice',item:'old',correct:true};
  const d={...e,topic:'shapes',kind:'Diagnostic',item:'new',correct:false};
  const [t]=mastery([e,{...e,prompt:'Other'},d,{...d,prompt:'Angles'},e]);
  assert.deepEqual([t.total,t.correct,t.baseline,t.level],[2,1,0,'Review']);
  assert.equal(mastery([e,e,e])[0].level,'Building evidence');
});
test('Adaptive rounds prioritize weak topics, spread coverage and match difficulty',()=>{
  const topics=mastery([{topic:'Shapes',prompt:'Diagnostic',kind:'Diagnostic',item:'d',correct:false}]);
  assert.deepEqual(choose([q,{...q,topic:'Area'},{...q,prompt:'Square?',difficulty:'Foundation'}],topics),[2,1,0]);
});
test('LMS grading does not expose assessment answers',()=>{
  const result=grade([q],[1],false);
  assert.equal(result.score,0);
  assert.equal(result.feedback,undefined);
  assert.equal(grade([q],[0],true).feedback?.[0].answer,'3');
  assert.throws(()=>grade([q],[],false));
  assert.throws(()=>grade([q],[2],false));
  assert.throws(()=>question.parse({...q,choices:['One','one']}));
  assert.throws(()=>question.parse({...q,correct:2}));
});
test('LMS materials require secure, credential-free media URLs',()=>{
  const video={title:'Shapes',topic:'Geometry',text:'Watch',kind:'Video'};
  for(const url of [undefined,'javascript:alert(1)','http://example.org/','https://user:pass@example.org/'])
    assert.throws(()=>material.parse({...video,url}));
  material.parse({...video,url:'https://example.org/video.mp4'});
});
test('LMS family overrides never grant content, grading or class reporting access',()=>{
  const actor:TenantAccessProfile={roleCode:'PARENT',permissions:['lms.view','lms.content.manage','lms.report.view','lms.quiz.manage','lms.attempt'],
    disabledFeatures:new Set(),accountId:'a',profileId:'p',tenantId:'t',campusId:'c',allowedCampusIds:['c'],roleCodes:['PARENT'],
    isCompanyRole:false,isInstitutionAdminRole:false};
  assert.deepEqual(rights(actor),{family:true,content:false,quiz:false,report:false,attempt:false});
  assert.equal(rights({...actor,roleCode:'STUDENT'}).attempt,true);
  assert.throws(()=>rights({...actor,disabledFeatures:new Set(['LMS'])}));
  assert.throws(()=>rights({...actor,permissions:[]}));
});
