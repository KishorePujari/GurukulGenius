import {execFileSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {mkdir,mkdtemp,readFile,writeFile,rm,rename,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';

process.umask(0o077);
const base=await mkdtemp('/tmp/gg-test-');
const bin=process.env.PG_BIN || (process.platform==='darwin'?'/Library/PostgreSQL/16/bin':'');
const data=join(base,'source');
const env={PATH:process.env.PATH,PG_BIN:bin,PGHOST:base,PGPORT:'5432',PGUSER:'fixture',PGDATABASE:'postgres',
  DATABASE_URL:'postgresql://fixture@localhost/postgres?host='+encodeURIComponent(base),
  BACKUP_CONFIG_VERSION:'fixture-v1',BACKUP_SCRATCH:base,
  BACKUP_REGION:'fixture',BACKUP_DIR:join(base,'copies'),BACKUP_REPLICA:join(base,'remote'),
  BACKUP_UPLOADS:join(base,'uploads'),BACKUP_KEY_FILE:join(base,'secret'),NODE_ENV:'production',DOTENV_CONFIG_PATH:'/dev/null'};
function pg(tool,...args) {
  return execFileSync(join(bin,tool),args,{env,encoding:'utf8',stdio:['ignore','pipe','pipe']});
}
function task(...args) {
  return execFileSync(process.execPath,['scripts/recovery.mjs',...args],{env,encoding:'utf8',stdio:'pipe'});
}
let started=false;
try {
  for(const dir of [env.BACKUP_DIR,env.BACKUP_REPLICA,env.BACKUP_UPLOADS]) await mkdir(dir);
  const secret=randomBytes(32);
  await writeFile(env.BACKUP_KEY_FILE,secret);
  await writeFile(join(env.BACKUP_UPLOADS,'sample.txt'),'sample');
  pg('initdb','-D',data,'-U','fixture','--auth-local=trust','--auth-host=reject','--encoding=UTF8','--locale=C');
  pg('pg_ctl','-D',data,'-l',join(base,'db.log'),'-o',"-c listen_addresses='' -k "+base,'-w','start');
  started=true;
  pg('psql','-X','-v','ON_ERROR_STOP=1','-c',`CREATE EXTENSION pgcrypto;
    CREATE TABLE institutions(id int); INSERT INTO institutions VALUES(1);
    CREATE TABLE auth_accounts(id int); CREATE TABLE students(id int);
    CREATE TABLE schema_migrations(id text); INSERT INTO schema_migrations VALUES('fixture');
    CREATE TABLE auth_sessions(revoked_at timestamptz); INSERT INTO auth_sessions VALUES(null);
    CREATE TABLE auth_otps(consumed_at timestamptz);
    CREATE TABLE auth_password_reset_tokens(used_at timestamptz);`);
  assert.throws(()=>task('health'));
  console.log(task('scheduled'));
  task('scheduled');
  console.log(task('health'));
  const dir=join(env.BACKUP_DIR,'fixture');
  const ids=(await readdir(dir)).filter(x=>!x.startsWith('.'));
  assert.equal(ids.length,1);
  const status=join(dir,'.status.json');
  const stale=JSON.parse(await readFile(status,'utf8'));
  await writeFile(status,JSON.stringify({...stale,verified:1,drilled:1}));
  assert.throws(()=>task('health'));
  assert.match(task('scheduled'),/restored/);
  task('health');
  const id=ids[0],target=join(base,'restored');
  assert.throws(()=>task('restore',id,data));
  assert.throws(()=>task('restore','../source',target));
  await writeFile(env.BACKUP_KEY_FILE,randomBytes(32));
  assert.throws(()=>task('verify'));
  await writeFile(env.BACKUP_KEY_FILE,secret);
  await writeFile(join(dir,id,'database.enc'),'bad',{flag:'a'});
  assert.throws(()=>task('drill'));
  await rename(env.BACKUP_DIR,join(base,'lost'));
  env.BACKUP_DIR=env.BACKUP_REPLICA;
  delete env.BACKUP_REPLICA;
  console.log(task('restore',id,target));
  assert.equal(await readFile(join(target,'uploads','sample.txt'),'utf8'),'sample');
  assert.equal(await readFile(join(target,'RECOVERY_COMPLETE'),'utf8'),id);
  pg('pg_ctl','-D',join(target,'pgdata'),'-l',join(target,'postgres.log'),'-o',"-c listen_addresses='' -k "+target,'-w','start');
  try {
    assert.equal(pg('psql','-U','gg_recovery','-h',target,'-XAtc','SELECT count(*) FROM auth_sessions WHERE revoked_at IS NULL').trim(),'0');
    assert.equal(pg('psql','-U','gg_recovery','-h',target,'-XAtc','SELECT count(*) FROM institutions').trim(),'1');
  } finally {pg('pg_ctl','-D',join(target,'pgdata'),'-m','fast','-w','stop');}
  assert.equal(pg('psql','-XAtc','SELECT count(*) FROM auth_sessions WHERE revoked_at IS NULL').trim(),'1');
  console.log('Recovery isolation, replication, tamper rejection and restore passed');
} catch(error) {
  console.error(error.stdout?.toString(),error.stderr?.toString());
  throw error;
} finally {
  if(started) pg('pg_ctl','-D',data,'-m','fast','-w','stop');
  await rm(base,{recursive:true,force:true});
}
