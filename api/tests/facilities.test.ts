import test from 'node:test';
import assert from 'node:assert/strict';
import {rights,transition} from '../src/services/facilities.js';

test('only assigned staff or managers progress work; closure requires management',()=>{
  transition('Assigned','In progress',false,true,false);
  transition('In progress','Completed',false,true,true);
  transition('Completed','Closed',true,false,true);
  transition('Completed','In progress',true,false,false);
  assert.throws(()=>transition('Assigned','In progress',false,false,false));
  assert.throws(()=>transition('Completed','Closed',false,true,false));
  assert.throws(()=>transition('Assigned','Cancelled',true,false,true));
  assert.throws(()=>transition('Closed','Assigned',true,true,false));
});
test('facilities staff cannot grant themselves finance or asset privileges',()=>{
  const a={roleCode:'TECHNICIAN',permissions:['facilities.view'],disabledFeatures:new Set<string>()} as Parameters<typeof rights>[0];
  assert.deepEqual(rights(a),{manage:false,assets:false,expense:false});
  assert.throws(()=>rights({...a,roleCode:'PARENT'}));
  assert.throws(()=>rights({...a,roleCode:'VENDOR'}));
  assert.throws(()=>rights({...a,disabledFeatures:new Set(['FACILITIES'])}));
  assert.equal(rights({...a,permissions:[...a.permissions,'facilities.manage']}).expense,false);
});
