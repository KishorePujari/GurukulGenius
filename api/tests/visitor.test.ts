import assert from 'node:assert/strict';
import test from 'node:test';
import {allowed,qr,rights} from '../src/services/visitor.js';
const pass={kind:'Pickup',state:'Released',valid:true,expired:false,linked:true,own:false,
  maker:'parent',reviewer:'teacher',releaser:'second'};
const access={family:false,pickup:false,approve:true,release:true,gate:true,manage:true,alert:true,register:true};
test('pickup requires a valid link, release and independent verification',()=>{
  assert.ok(allowed(pass,access,'security').includes('Collected'));
  for(const who of ['parent','teacher','second'])assert.ok(!allowed(pass,access,who).includes('Collected'));
  for(const patch of [{linked:false},{valid:false},{state:'Cancelled'},{state:'Approved'},{state:'Collected'}])
    assert.ok(!allowed({...pass,...patch},access,'security').includes('Collected'));
  assert.ok(!allowed({...pass,state:'Pending'},access,'parent').includes('Approved'));
});
test('expired visit cannot enter but an existing visitor can leave',()=>{
  const v={...pass,kind:'Guest',expired:true,valid:false,state:'Approved'};
  assert.ok(!allowed(v,access,'security').includes('Inside'));
  assert.ok(allowed({...v,state:'Inside'},access,'security').includes('Exited'));
});
test('parent overrides cannot grant gate authority',()=>{
  const a={roleCode:'PARENT',permissions:['visitor.view','visitor.gate','pickup.request','visitor.alert','visitor.manage'],
    disabledFeatures:new Set<string>()} as Parameters<typeof rights>[0];
  const r=rights(a);
  assert.ok(r.pickup&&!r.gate&&!r.manage&&!r.alert);
  assert.throws(()=>rights({...a,disabledFeatures:new Set(['VISITOR_MANAGEMENT'])}));
});
test('QR renders locally as a PNG',async()=>assert.match(await qr(crypto.randomUUID()),/^data:image\/png;base64,/));
