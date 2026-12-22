import type {Client} from './people-import.js';
import {SetupConflict} from './onboarding.js';
import type {Purchase,Movement} from '../services/procurement.js';
export type Store={institutionId:string;campusId:string};
const keys=(s:Store)=>[s.institutionId,s.campusId];
const where='institution_id=$1 AND campus_id=$2';

export async function lock(c:Client,s:Store,write:boolean){
  const result=await c.query(`SELECT id FROM campuses WHERE institution_id=$1 AND id=$2 AND is_active`+
    (write?' FOR UPDATE':''),keys(s));
  if(!result.rowCount)throw new SetupConflict('Campus unavailable.');
}
export async function product(c:Client,s:Store,profile:string,p:{sku:string;name:string;unit:string;minimum:number}){
  await c.query(`INSERT INTO store_products(institution_id,campus_id,sku,name,unit,minimum,created_by)
    VALUES($1,$2,$3,$4,$5,$6,$7)`,[...keys(s),p.sku,p.name,p.unit,p.minimum,profile]);
}
export async function order(c:Client,s:Store,profile:string,account:string,p:Purchase){
  await c.query(`INSERT INTO store_orders(institution_id,campus_id,po,vendor,category,purpose,maker,created_by)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,[...keys(s),p.po,p.vendor,p.category,p.purpose,account,profile]);
  const r=await c.query(`INSERT INTO store_lines(institution_id,campus_id,po,sku,quantity,price)
    SELECT $1,$2,$3,l.sku,l.quantity,l.price FROM jsonb_to_recordset($4::jsonb) l(sku text,quantity int,price bigint)
    JOIN store_products p ON p.institution_id=$1 AND p.campus_id=$2 AND p.sku=l.sku`,
    [...keys(s),p.po,JSON.stringify(p.lines)]);
  if(r.rowCount!==p.lines.length) throw new SetupConflict('Select products from this campus.');
}
export async function review(c:Client,s:Store,profile:string,account:string,p:{po:string;decision:string;reason:string}){
  const r=await c.query(`UPDATE store_orders SET state=$4,reason=$5,reviewer=$6,reviewed_at=now()
    WHERE `+where+` AND po=$3 AND state='Pending' AND maker<>$7`,[...keys(s),p.po,p.decision,p.reason,profile,account]);
  if(!r.rowCount) throw new SetupConflict('A different account must review a pending order.');
}
export async function move(c:Client,s:Store,profile:string,p:Movement){
  const args=[...keys(s),p.ref,p.po||null];
  const movement=await c.query(`INSERT INTO store_movements(institution_id,campus_id,ref,po,purpose,created_by)
    SELECT $1,$2,$3,$4,$5,$6 WHERE $4::text IS NULL OR EXISTS(
      SELECT FROM store_orders WHERE `+where+` AND po=$4 AND state='Approved')`,
    [...args,p.purpose,profile]);
  if(!movement.rowCount)throw new SetupConflict('Approved order required.');
  for(const line of p.lines){
    let price='0';
    if(p.po){
      const r=await c.query(`UPDATE store_lines SET received=received+$5 WHERE `+where+`
        AND po=$3 AND sku=$4 AND received+$5<=quantity RETURNING price`,[...keys(s),p.po,line.sku,line.quantity]);
      if(!r.rowCount)throw new SetupConflict('Quantity exceeds outstanding order for '+line.sku);
      price=r.rows[0].price;
    }
    const delta=p.po?line.quantity:-line.quantity;
    const stock=await c.query(`UPDATE store_products SET stock=stock+$4 WHERE `+where+` AND sku=$3 AND stock+$4>=0`,
      [...keys(s),line.sku,delta]);
    if(!stock.rowCount)throw new SetupConflict('Insufficient campus stock for '+line.sku);
    await c.query(`INSERT INTO store_inventory_transactions(institution_id,campus_id,ref,sku,delta,price)
      VALUES($1,$2,$3,$4,$5,$6)`,[...keys(s),p.ref,line.sku,delta,price]);
  }
}
const invoiceJoin=`LEFT JOIN LATERAL (
  SELECT b.bill,b.state,b.amount FROM store_invoices i JOIN expense_bills b ON b.institution_id=$1 AND b.campus_id=$2 AND b.id=i.bill_id
  WHERE i.institution_id=$1 AND i.campus_id=$2 AND i.ref=m.ref ORDER BY b.created_at DESC LIMIT 1
) inv ON true`;
export async function match(c:Client,s:Store,ref:string){
  return (await c.query(`SELECT o.vendor,o.category,m.po,inv.state,
    (SELECT sum(delta*price) FROM store_inventory_transactions WHERE `+where+` AND ref=$3) AS total
    FROM store_movements m JOIN store_orders o ON o.institution_id=$1 AND o.campus_id=$2 AND o.po=m.po
    `+invoiceJoin+` WHERE m.institution_id=$1 AND m.campus_id=$2 AND m.ref=$3 AND o.state='Approved'`,
    [...keys(s),ref])).rows[0];
}
export async function link(c:Client,s:Store,ref:string,id:string){
  await c.query('INSERT INTO store_invoices(institution_id,campus_id,ref,bill_id) VALUES($1,$2,$3,$4)',[...keys(s),ref,id]);
}
export async function list(c:Client,s:Store,tab:string,page:number,q:string,account:string){
  const args=[...keys(s),page*25,'%'+q+'%'];
  if(tab==='stock')return (await c.query(`SELECT sku,name,unit,minimum,stock,damaged FROM store_products WHERE `+where+`
    AND (sku ILIKE $4 OR name ILIKE $4) ORDER BY (stock<=minimum) DESC,sku LIMIT 26 OFFSET $3`,args)).rows;
  if(tab==='orders')return (await c.query(`SELECT o.po,o.vendor,o.category,o.purpose,o.state,o.reason,o.created_at,o.maker=$5 AS mine,
    (SELECT jsonb_agg(jsonb_build_object('sku',l.sku,'name',p.name,'unit',p.unit,'quantity',l.quantity,'price',l.price,'received',l.received) ORDER BY l.sku)
    FROM store_lines l JOIN store_products p ON p.institution_id=$1 AND p.campus_id=$2 AND p.sku=l.sku
    WHERE l.institution_id=$1 AND l.campus_id=$2 AND l.po=o.po) AS lines FROM store_orders o WHERE `+where+`
    AND (po ILIKE $4 OR vendor ILIKE $4) ORDER BY created_at DESC,po LIMIT 26 OFFSET $3`,[...args,account])).rows;
  return (await c.query(`SELECT m.ref,m.po,m.purpose,m.operation,m.created_at,o.vendor,inv.bill,inv.state,
    (SELECT jsonb_agg(jsonb_build_object('sku',sku,'quantity',delta,'damaged',quarantine_delta,'price',price) ORDER BY sku)
    FROM store_inventory_transactions WHERE `+where+` AND ref=m.ref) AS lines
    FROM store_movements m LEFT JOIN store_orders o ON o.institution_id=$1 AND o.campus_id=$2 AND o.po=m.po
    `+invoiceJoin+` WHERE m.institution_id=$1 AND m.campus_id=$2 AND (m.ref ILIKE $4 OR m.po ILIKE $4 OR o.vendor ILIKE $4 OR inv.bill ILIKE $4)
    ORDER BY m.created_at DESC,m.ref LIMIT 26 OFFSET $3`,args)).rows;
}
