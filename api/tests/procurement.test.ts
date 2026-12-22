import test from 'node:test';
import assert from 'node:assert/strict';
import {rights,purchase,checkInvoice} from '../src/services/procurement.js';

test('invoice matching needs both store and finance grants',()=>{
  const a={roleCode:'SUPER_ADMIN',disabledFeatures:new Set<string>(),
    permissions:['procurement.view','procurement.invoice']} as Parameters<typeof rights>[0];
  assert.equal(rights(a).invoice,false);
  a.permissions.push('fees.books.manage','fees.books.view');
  assert.equal(rights(a).invoice,true);
  assert.equal(rights({...a,disabledFeatures:new Set(['FEES_MANAGEMENT'])}).invoice,false);
  assert.throws(()=>rights({...a,disabledFeatures:new Set(['PROCUREMENT'])}));
  assert.throws(()=>rights({...a,roleCode:'PARENT'}));
});
test('invoice must match received cost and cannot duplicate an active bill',()=>{
  const receipt={state:null,total:'151'};
  checkInvoice(receipt,151);
  checkInvoice({...receipt,state:'Rejected'},151);
  for(const state of ['Pending','Approved'])assert.throws(()=>checkInvoice({...receipt,state},151));
  assert.throws(()=>checkInvoice(receipt,150));
  assert.throws(()=>checkInvoice(undefined,151));
});
test('orders reject duplicate SKUs, fractional quantities and out-of-range totals',()=>{
  const line={sku:'Pen',quantity:2,price:150};
  const order={po:'PO1',vendor:'Test',category:'Supplies',purpose:'Class',lines:[line]};
  assert.equal(purchase.parse(order).lines[0].sku,'PEN');
  assert.throws(()=>purchase.parse({...order,lines:[line,{...line,sku:' PEN '}]}));
  assert.throws(()=>purchase.parse({...order,lines:[{...line,quantity:0.5}]}));
  assert.throws(()=>purchase.parse({...order,lines:[{...line,price:999999999999}]}));
});
