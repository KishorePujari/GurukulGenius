import {Client} from 'pg';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {env} from '../src/config.js';

const client=new Client({connectionString:env.DATABASE_URL});
const suffix=randomUUID().replaceAll('-','');
const inbox='inbox_'+suffix, delivery='delivery_'+suffix;
await client.connect();
try {
  // Use private channels and session-local objects. Never wake a deployed worker.
  await client.query('SET search_path=pg_temp');
  await client.query('CREATE TEMP TABLE communication_inbox (institution_id uuid,profile_id uuid,unread_count int,is_archived bool,is_muted bool,last_message_id uuid)');
  await client.query('CREATE TEMP TABLE notification_delivery_queue (id int)');
  await client.query('CREATE TEMP TABLE notifications (id int)');
  const sql=await readFile(new URL('../sql/migrations/099_notification_events.sql',import.meta.url),'utf8');
  await client.query(sql.replaceAll('FUNCTION gg_', 'FUNCTION pg_temp.gg_')
    .replaceAll("'gg_inbox'","'"+inbox+"'").replaceAll("'gg_delivery'","'"+delivery+"'"));
  await client.query('LISTEN '+inbox);
  await client.query('LISTEN '+delivery);
  const signals:string[]=[];
  client.on('notification',(e:{channel:string;payload:string})=>signals.push(e.channel+':'+e.payload));
  const profile=randomUUID(),school=randomUUID();
  await client.query('BEGIN');
  await client.query('INSERT INTO notifications VALUES (1)');
  await client.query('ROLLBACK');
  await client.query('BEGIN');
  await client.query('INSERT INTO notification_delivery_queue VALUES (1),(2)');
  await client.query('INSERT INTO notifications VALUES (1)');
  assert.equal(signals.length,0);
  await client.query('COMMIT');
  await client.query('SELECT 1');
  assert.deepEqual(signals,[delivery+':']);
  await client.query('INSERT INTO communication_inbox VALUES($1,$2,1)',[school,profile]);
  await client.query('UPDATE communication_inbox SET unread_count=0');
  await client.query('SELECT 1');
  assert.deepEqual(signals.slice(1),Array(2).fill(inbox+':'+school+':'+profile));
  console.log('Notification commit, rollback, read and queue signals passed');
} finally {await client.end();}
