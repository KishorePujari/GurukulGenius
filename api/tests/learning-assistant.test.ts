import test from 'node:test';
import assert from 'node:assert/strict';
import {assist,request} from '../src/services/learning-assistant.js';

const ctx={...request.parse({mode:'Practice',doubt:'What is a square?'}),
  lesson:'Triangles have three sides. A square has four equal sides.',topic:'Shapes',
  grade:'Class 3',subject:'Math',difficulty:'Foundation',correct:0,total:2,recentMisses:2,visit:1};

test('Tutor uses a local structured exercise and the learner level',async()=>{
  const result=await assist(ctx,async(url,options)=>{
    assert.equal(url,'http://127.0.0.1:11434/api/chat');
    const input=JSON.parse(JSON.parse(String(options?.body)).messages[1].content);
    assert.equal(input.difficulty,'Foundation');
    assert.equal(input.recentMisses,2);
    assert.match(input.passages[0],/square/);
    const content=JSON.stringify({steps:['Compare sides'],question:'How many?',hint:'Count',solution:'Four'});
    return Response.json({message:{content}});
  });
  assert.equal(result.ai,true);
  assert.equal(result.solution,'Four');
});
test('Invalid replies fall back to lesson recall; input is bounded',async()=>{
  assert.throws(()=>request.parse({mode:'Practice',doubt:'x'.repeat(501)}));
  const result=await assist(ctx,async()=>Response.json({message:{content:'{}'}}));
  assert.equal(result.ai,false);
  assert.match(result.question,/____/);
  assert.equal(result.solution,'A square has four equal sides.');
});
