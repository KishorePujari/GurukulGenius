import assert from 'node:assert/strict';
import {db} from '../src/db.js';
import {wardDays,wardPeers} from '../src/repositories/ward-trends.js';
import {wardTrend} from '../src/services/ward-trends.js';

const client=await db.connect();
try{
  await client.query(`CREATE TEMP TABLE attendance_sessions(id int,institution_id int,attendance_date date);
    CREATE TEMP TABLE attendance_entries(session_id int,institution_id int,student_id int,is_active boolean,status text);
    INSERT INTO attendance_sessions VALUES (1,1,'2026-01-31'),(2,1,'2026-02-01'),(3,2,'2026-02-01');
    INSERT INTO attendance_entries VALUES (1,1,1,true,'PRESENT'),(2,1,1,true,'ABSENT'),(2,1,1,true,'HALF_DAY'),
      (3,2,1,true,'PRESENT'),(2,1,2,true,'PRESENT'),(2,1,1,false,'LATE');`);
  const rows=await wardDays('1','1',['2026-01','2026-02','2026-01'],client);
  assert.equal(rows.length,2);
  assert.equal(wardTrend(rows,'2026-01').totals.totalMarked,1);
  assert.equal(wardTrend(rows,'2026-02').totals.attendancePercent,50);
  await client.query(`CREATE TEMP TABLE students(id int,institution_id int,is_active boolean,soft_deleted boolean);
    CREATE TEMP TABLE student_academic_details(student_id int,institution_id int,campus_course_section_id int,is_active boolean,is_current boolean);
    INSERT INTO students VALUES(1,1,true,false),(2,1,true,false),(3,2,true,false);
    INSERT INTO student_academic_details VALUES(1,1,1,true,true),(2,1,1,true,true),(3,2,1,true,true)`);
  const peers=await wardPeers('1','1','2026-02-01','2026-02-28','1',client);
  assert.equal(peers.strength,2);
  assert.equal(Number(peers.median_percent),75);
  assert.equal(Number(peers.my_percentile),50);
  console.log('Ward isolation, institution isolation, inactive rows, duplicate months and date boundaries passed');
}finally{client.release();await db.end();}
