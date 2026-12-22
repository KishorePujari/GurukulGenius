import test from 'node:test';
import assert from 'node:assert/strict';
import {skill,reflection,assessment} from '../src/services/life-skills.js';

test('Life skills require a supported category, distinct options and two criteria',()=>{
  const task={title:'Listen',topic:'Communication',scenario:'Group discussion',task:'Write a response',
    choices:['Ask','Listen','Talk'],correct:1,explanation:'Let others speak.',criteria:['Clarity','Empathy']};
  assert.ok(skill.safeParse(task).success);
  for(const patch of [{topic:'Other'},{choices:['Ask','ask ','Skip']},{correct:3},{criteria:['Listen','Listen']}])
    assert.equal(skill.safeParse({...task,...patch}).success,false);
});
test('Students cannot assign ratings and teachers must rate both criteria',()=>{
  const work={choice:0,reflection:'Let us hear your ideas.'};
  assert.deepEqual(reflection.parse({...work,ratings:[2,2]}),work);
  assert.throws(()=>reflection.parse({...work,reflection:' '}));
  for(const ratings of [[2],[0,3],[1.5,1]])assert.throws(()=>assessment.parse({ratings,feedback:'Try again.'}));
  assert.ok(assessment.safeParse({ratings:[0,2],feedback:'Give an example.'}).success);
});
