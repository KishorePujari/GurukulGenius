import test from 'node:test';
import assert from 'node:assert/strict';
import {initial,queue,spell,vocabulary} from '../src/services/reading-journey.js';

test('Reading glossary uses normalized passage words and contextual examples',()=>{
  const text='Read a book. A café has books.';
  const bank=vocabulary(text,[{word:'Cafe\u0301',meaning:'Coffee shop'}]);
  assert.equal(bank[0].example,'A café has books.');
  assert.throws(()=>vocabulary(text,[{word:'absent',meaning:'Missing'}]));
  assert.equal(vocabulary('Cat cat',[]).length,1);
  assert.equal(vocabulary('नमस्ते दुनिया',[]).length,2);
});
test('Spelling reviews misses before unseen words and resets broken streaks',()=>{
  const bank=vocabulary('apple banana orange tomato carrot potato',[]);
  const state=initial(bank.length);
  const answers=['Apple','wrong','orange','tomato','carrot'];
  assert.throws(()=>spell(state,bank,answers.slice(1),0));
  spell(state,bank,answers,0);
  assert.deepEqual(queue(state).slice(0,2),[1,5]);
  assert.equal(state.spelling,'4 / 5');
  const single=initial(1);
  for(let i=0;i<3;i++)spell(single,bank,['APPLE'],i);
  assert.equal(single.mastered,1);
  spell(single,bank,['appel'],3);
  assert.equal(single.mastered,0);
});
