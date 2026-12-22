import test from 'node:test';
import assert from 'node:assert/strict';
import {entry} from '../src/services/portfolio.js';

test('Portfolio validates category evidence, calendar dates and links',()=>{
  const base={title:'Debate',description:'Presented a case',occurred:'2026-08-01',category:'Achievement'};
  for(const category of ['Achievement','Extracurricular','Behaviour'])assert.ok(entry.safeParse({...base,category}).success);
  for(const patch of [{category:'Certificate'},{category:'Skill'},{occurred:'2026-02-30'},
    {url:'not a url'},{url:'javascript:alert(1)'},{url:'https://user:password@example.org'},{category:'Other'}])
    assert.equal(entry.safeParse({...base,...patch}).success,false);
  assert.ok(entry.safeParse({...base,category:'Certificate',issuer:'School',url:'https://example.org/art.pdf'}).success);
  assert.ok(entry.safeParse({...base,category:'Skill',level:'Proficient'}).success);
});
