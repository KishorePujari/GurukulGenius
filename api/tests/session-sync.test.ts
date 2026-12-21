import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {sendViaProvider} from '../src/services/notification-providers-service.js';
import {syncCalendar} from '../src/services/timetable.js';

test('calendar patch removes, updates and adds events and leaves the baseline intact',async()=>{
  const source=readFileSync(new URL('../../web/session-sync.js',import.meta.url),'utf8');
  const window:any={};
  runInNewContext(source,{window,navigator:{},TextEncoder});
  const previous=[{id:'one',title:'Old'},{id:'two'},{id:'three'}];
  const events=[{id:'one',title:'New'},{id:'three'},{id:'four'}];
  const client={query:async()=>({rows:[{version:4,events,previous,days:[1,2]}]})};
  const change=await syncCalendar({institutionId:'i',campusId:'c',yearId:'y'},3,client);
  assert.equal(change.mode,'delta');
  assert.equal(change.events?.length,2);
  const old={events:previous,workingDays:[1],publishedVersion:3};
  const merged=window.GGSync.merge(old,change);
  assert.deepEqual(JSON.parse(JSON.stringify(merged)),{publishedVersion:4,events,workingDays:[1,2]});
  assert.equal(old.events[0].title,'Old');
  assert.equal(window.GGSync.merge(merged,{mode:'unchanged',publishedVersion:4}),merged);
  assert.throws(()=>window.GGSync.merge(null,change));
  assert.throws(()=>window.GGSync.merge(merged,change));
});

test('old WhatsApp requests cannot dispatch even in mock mode',async()=>{
  const result=await sendViaProvider({channel:'WHATSAPP',notificationId:'test',institutionId:'test',
    recipient:{profileId:'example'},priority:'NORMAL',title:'Test',body:'Test'});
  assert.equal(result.ok,false);
  assert.equal(result.errorCode,'CHANNEL_DISABLED');
});
