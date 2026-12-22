import 'dotenv/config';
import {Client} from 'pg';
import {createCipheriv,createDecipheriv,createHash,randomBytes,randomUUID} from 'node:crypto';
import {createReadStream,createWriteStream} from 'node:fs';
import {cp,mkdir,mkdtemp,readFile,writeFile,readdir,lstat,realpath,rename,rm,open} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {pipeline} from 'node:stream/promises';
import {tmpdir} from 'node:os';
import {join,resolve,relative,isAbsolute,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

process.umask(0o077);
const api=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const env=process.env;
const [action,arg,destination]=process.argv.slice(2);
const bin=env.PG_BIN || (process.platform==='darwin'?'/Library/PostgreSQL/16/bin':'');
const idPattern=/^\d{13}-[0-9a-f-]{36}$/;
const hour=3600000;
let root,key,region,scratch;
function check(ok,message){if(!ok) throw new Error(message);}
function report(event,details={}) {
  console.log(JSON.stringify({time:new Date().toISOString(),region,event,...details}));
}
function inside(parent,child) {
  const path=relative(parent,child);
  return !path || (!path.startsWith('../') && path!=='..' && !isAbsolute(path));
}

// Child processes receive only connection parameters for their current task.
function run(name,args,connection={},output) {
  const cmd=name==='tar'?name:join(bin,name);
  const proc=spawn(cmd,args,{env:{PATH:env.PATH,LANG:'C',COPYFILE_DISABLE:'1',...connection},
    stdio:['ignore',output?'pipe':'ignore','pipe']});
  let diagnostic='';
  proc.stderr.on('data',data=>{if(diagnostic.length<2048) diagnostic+=data;});
  const done=new Promise((accept,reject)=>{
    proc.once('error',reject);
    proc.once('close',code=>code===0?accept():reject(new Error(name+' failed: '+diagnostic.split('\n')[0].slice(0,160))));
  });
  if (!output) return done;
  return Promise.allSettled([done,output(proc.stdout)]).then(results=>{
    for(const result of results) if(result.status==='rejected') throw result.reason;
  });
}
async function seal(folder,id,name,input){
  const iv=randomBytes(12);
  const cipher=createCipheriv('aes-256-gcm',key,iv);
  cipher.setAAD(Buffer.from(JSON.stringify([1,region,id,name])));
  const file=join(folder,name+'.enc');
  await writeFile(file,iv,{flag:'wx'});
  await pipeline(input,cipher,createWriteStream(file,{flags:'a'}));
  await writeFile(file,cipher.getAuthTag(),{flag:'a'});
}
async function unseal(folder,id,name,target) {
  const path=join(folder,name+'.enc');
  const info=await lstat(path);
  check(info.isFile() && info.size>28,'Invalid encrypted artifact');
  const fd=await open(path,'r');
  try {
    const iv=Buffer.alloc(12),tag=Buffer.alloc(16);
    await fd.read(iv,0,12,0);
    await fd.read(tag,0,16,info.size-16);
    const cipher=createDecipheriv('aes-256-gcm',key,iv);
    cipher.setAAD(Buffer.from(JSON.stringify([1,region,id,name])));
    cipher.setAuthTag(tag);
    // Never parse or restore unauthenticated plaintext.
    await pipeline(fd.createReadStream({start:12,end:info.size-17,autoClose:false}),cipher,target);
  } finally {await fd.close();}
}

async function inventory(dir) {
  const hash=createHash('sha256');
  let count=0,bytes=0;
  async function visit(path) {
    for(const name of (await readdir(path)).sort()){
      const file=join(path,name),info=await lstat(file);
      if(info.isDirectory()){await visit(file);continue;}
      check(info.isFile() && info.nlink===1,'Uploads must contain only regular, unlinked files');
      hash.update(JSON.stringify([relative(dir,file),info.size]));
      for await(const chunk of createReadStream(file)) hash.update(chunk);
      count++;bytes+=info.size;
    }
  }
  await visit(dir);
  return {count,bytes,digest:hash.digest('hex')};
}
async function counts(client) {
  return (await client.query(`SELECT (SELECT count(*) FROM public.institutions) schools,
    (SELECT count(*) FROM public.auth_accounts) accounts,(SELECT count(*) FROM public.students) students,
    (SELECT count(*) FROM public.schema_migrations) migrations,
    (SELECT max(id) FROM public.schema_migrations) version`)).rows[0];
}
function same(a,b){check(JSON.stringify(a)===JSON.stringify(b),'Recovery comparison failed');}

async function capture(folder,id) {
  check(env.DATABASE_URL,'DATABASE_URL required');
  const uploads=await realpath(env.BACKUP_UPLOADS || join(api,'uploads'));
  check(!inside(uploads,root) && !inside(root,uploads) && !inside(uploads,scratch),'Backup and uploads paths must be separate');
  const client=new Client({connectionString:env.DATABASE_URL});
  await client.connect();
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const files=await inventory(uploads);
    const snapshot=(await client.query('SELECT pg_export_snapshot() AS id')).rows[0].id;
    const database=await counts(client);
    const p=client.connectionParameters;
    const url=new URL(env.DATABASE_URL);
    const connection={PGHOST:p.host,PGPORT:String(p.port),PGDATABASE:p.database,PGUSER:p.user,
      PGPASSWORD:client.password||'',PGSSLMODE:url.searchParams.get('sslmode') || (p.ssl?'verify-full':'disable')};
    for(const option of ['sslrootcert','sslcert','sslkey']) {
      if(url.searchParams.has(option)) connection['PG'+option.toUpperCase()]=url.searchParams.get(option);
    }
    await run('pg_dump',['-w','-Fc','--snapshot='+snapshot],connection,stream=>seal(folder,id,'database',stream));
    await client.query('COMMIT');
    await run('tar',['-czf','-','-C',uploads,'.'],{},stream=>seal(folder,id,'uploads',stream));
    same(files,await inventory(uploads));
    await seal(folder,id,'manifest',[Buffer.from(JSON.stringify({id,region,database,files,
      configurationVersion:env.BACKUP_CONFIG_VERSION||'unspecified'}))]);
  } finally {await client.end();}
}

async function unpack(folder,id,work) {
  check(idPattern.test(id) && (await lstat(folder)).isDirectory(),'Invalid recovery point');
  const manifest=join(work,'manifest.json');
  for(const [name,target] of [['manifest',manifest],['database',join(work,'db.dump')],['uploads',join(work,'files.tgz')]]) {
    await unseal(folder,id,name,createWriteStream(target,{flags:'wx'}));
  }
  const info=JSON.parse(await readFile(manifest,'utf8'));
  check(info.id===id && info.region===region,'Incorrect region or recovery point');
  await run('pg_restore',['--list',join(work,'db.dump')]);
  const files=join(work,'uploads');
  await mkdir(files);
  await run('tar',['-xzf',join(work,'files.tgz'),'-C',files,'--no-same-owner']);
  same(info.files,await inventory(files));
  return info;
}

// A fresh private cluster avoids accepting any restore connection string or live target.
async function restoreCluster(work,info) {
  const data=join(work,'pgdata');
  const socket=await mkdtemp('/tmp/gg-pg-');
  const user='gg_recovery';
  const connection={PGHOST:socket,PGDATABASE:'postgres',PGUSER:user,PGPORT:'5432'};
  let started=false;
  try {
    await run('initdb',['-D',data,'-U',user,'--auth-local=trust','--auth-host=reject','--encoding=UTF8','--locale=C']);
    // Require an explicit private socket directory even on subsequent manual restarts.
    await writeFile(join(data,'postgresql.conf'),"\nlisten_addresses = ''\nunix_socket_directories = ''\n",{flag:'a'});
    await run('pg_ctl',['-D',data,'-l',join(work,'postgres.log'),'-o',"-c listen_addresses='' -k "+socket,'-w','start']);
    started=true;
    await run('pg_restore',['-w','--no-owner','--no-privileges','--exit-on-error','-d','postgres',join(work,'db.dump')],connection);
    const client=new Client({host:socket,user,port:5432,database:'postgres',ssl:false});
    await client.connect();
    try {
      same(info.database,await counts(client));
      await client.query('UPDATE public.auth_sessions SET revoked_at=now() WHERE revoked_at IS NULL');
      await client.query('UPDATE public.auth_otps SET consumed_at=now() WHERE consumed_at IS NULL');
      await client.query('UPDATE public.auth_password_reset_tokens SET used_at=now() WHERE used_at IS NULL');
    } finally {await client.end();}
  } finally {
    if(started) await run('pg_ctl',['-D',data,'-m','fast','-w','stop']);
    await rm(socket,{recursive:true,force:true});
  }
}

async function verify(folder,id,drill=false,output) {
  const started=Date.now();
  const work=output?resolve(output):await mkdtemp(join(scratch,'gg-check-'));
  if(output) await mkdir(work);
  try {
    const info=await unpack(folder,id,work);
    if(drill) await restoreCluster(work,info);
    if(output) {
      await rm(join(work,'db.dump'));
      await rm(join(work,'files.tgz'));
      await writeFile(join(work,'RECOVERY_COMPLETE'),id);
    }
    report(drill?'restored':'verified',{id,files:info.files.count,bytes:info.files.bytes,durationMs:Date.now()-started});
  } finally {
    if(!output) {
      const running=await lstat(join(work,'pgdata','postmaster.pid')).catch(err=>{
        if(err.code!=='ENOENT') throw err;
      });
      if(!running) await rm(work,{recursive:true,force:true});
    }
  }
}

async function points(dir) {
  return (await readdir(dir,{withFileTypes:true})).filter(d=>d.isDirectory() && idPattern.test(d.name))
    .map(d=>d.name).sort().reverse();
}
async function create() {
  const id=Date.now()+'-'+randomUUID();
  const staging=join(root,'.pending-'+id);
  await mkdir(staging);
  try {
    await capture(staging,id);
    await verify(staging,id);
    await rename(staging,join(root,id));
    report('published',{id});
    return id;
  } finally {await rm(staging,{recursive:true,force:true});}
}
async function replicate(id) {
  if(!env.BACKUP_REPLICA) return;
  const base=await realpath(env.BACKUP_REPLICA);
  check(!inside(base,root) && !inside(root,base),'Replica must be separate');
  const dir=join(base,region);
  await mkdir(dir,{recursive:true});
  check(await realpath(dir)===dir,'Invalid replica path');
  const staging=join(dir,'.pending-'+randomUUID());
  try {
    if(!(await points(dir)).includes(id)) {
      await cp(join(root,id),staging,{recursive:true,force:false,errorOnExist:true});
      await verify(staging,id);
      await rename(staging,join(dir,id));
    } else await verify(join(dir,id),id);
    report('replicated',{id});
  } finally {await rm(staging,{recursive:true,force:true});}
}
async function status() {
  try {return JSON.parse(await readFile(join(root,'.status.json'),'utf8'));}
  catch(err) {if(err.code==='ENOENT') return {}; throw err;}
}
async function save(state) {
  const temp=join(root,'.status-'+randomUUID());
  await writeFile(temp,JSON.stringify(state),{flag:'wx'});
  await rename(temp,join(root,'.status.json'));
}
async function scheduled() {
  const state=await status();
  try {
    const now=Date.now();
    const existing=await points(root);
    const latest=existing[0];
    check(!latest || Number(latest.slice(0,13))<=now,'Future-dated backup');
    const due=!latest || now-Number(latest.slice(0,13))>=24*hour;
    const id=due?await create():latest;
    const folder=join(root,id);
    const drillDue=!state.drilled || now-state.drilled>=168*hour || !existing.includes(state.drillId);
    if(!due && !drillDue && !state.failed && state.verified && now-state.verified<12*hour &&
      state.replica===(env.BACKUP_REPLICA||'') && state.id===id) return;
    if(!due) await verify(folder,id);
    await replicate(id);
    if(drillDue) {
      await verify(folder,id,true);
      state.drilled=Date.now();
      state.drillId=id;
    }
    // Only rotate after a healthy cycle. Keep the tested point and at least two recent copies.
    const days=Number(env.BACKUP_RETENTION_DAYS||0);
    check(Number.isInteger(days),'Invalid retention days');
    if(days) {
      check(Number.isInteger(days) && days>=7,'Retention must be at least seven days');
      for(const old of (await points(root)).slice(2)) {
        if(old===state.drillId || Number(old.slice(0,13))>=now-days*24*hour) continue;
        const dir=join(root,old);
        const entries=await readdir(dir);
        if(entries.sort().join(',')!=='database.enc,manifest.enc,uploads.enc') continue;
        await rm(dir,{recursive:true});
        report('expired',{id:old});
      }
    }
    await save({...state,id,verified:Date.now(),failed:false,replica:env.BACKUP_REPLICA||''});
  } catch(error) {
    await save({...state,failed:true});
    throw error;
  }
}
async function main() {
  region=env.BACKUP_REGION;
  check(/^[a-z0-9][a-z0-9_-]{0,47}$/.test(region||''),'Set BACKUP_REGION');
  check(isAbsolute(env.BACKUP_DIR||''),'Set absolute BACKUP_DIR');
  const base=await realpath(env.BACKUP_DIR);
  root=join(base,region);
  check(!inside(api,root),'Backups must be outside the API directory');
  if(['scheduled','create'].includes(action)) {
    const uploads=await realpath(env.BACKUP_UPLOADS||join(api,'uploads'));
    check(!inside(uploads,root) && !inside(root,uploads),'Choose separate uploads and backup paths');
    check(!inside(uploads,await realpath(env.BACKUP_KEY_FILE||'')),'Key must not be stored in uploads');
  }
  if(['create','scheduled'].includes(action)) await mkdir(root,{recursive:true,mode:0o700});
  check(await realpath(root)===root && ((await lstat(root)).mode & 0o077)===0,'Use a private region directory');
  if(action==='health') {
    const s=await status();
    const now=Date.now();
    check(!s.failed && s.id===(await points(root))[0] && s.id && now-Number(s.id.slice(0,13))<27*hour &&
      now-s.verified<15*hour && now-s.drilled<171*hour && (await points(root)).includes(s.drillId) &&
      s.replica===(env.BACKUP_REPLICA||''),'Backup missing, failed or overdue');
    report('healthy',{id:s.id,verified:s.verified,drilled:s.drilled,replicated:!!s.replica});
    return;
  }
  check(isAbsolute(env.BACKUP_KEY_FILE||''),'Set BACKUP_KEY_FILE');
  const secret=await realpath(env.BACKUP_KEY_FILE);
  const stat=await lstat(secret);
  check(stat.isFile() && !(stat.mode&0o077) && !inside(base,secret) && !inside(api,secret),'Use a separate private key file');
  key=await readFile(secret);
  check(key.length===32,'Expected 32 raw key bytes');
  scratch=await realpath(env.BACKUP_SCRATCH||tmpdir());
  check(!inside(base,scratch) && !inside(api,scratch),'Use separate scratch storage');
  if(env.BACKUP_REPLICA && ['create','scheduled'].includes(action)) {
    const replica=await realpath(env.BACKUP_REPLICA);
    const uploads=await realpath(env.BACKUP_UPLOADS||join(api,'uploads'));
    check(!inside(replica,secret) && !inside(replica,scratch) && !inside(uploads,replica) && !inside(api,replica),'Invalid replica location');
  }
  if(action==='scheduled' && env.NODE_ENV==='production')
    check(env.BACKUP_REPLICA && env.BACKUP_CONFIG_VERSION && env.BACKUP_SCRATCH,'Production schedule requires replica, configuration version and scratch storage');
  const lock=join(root,'.lock');
  await mkdir(lock);
  try {
    if(action==='scheduled') return await scheduled();
    if(action==='create') {
      const id=await create();
      await replicate(id);
      return;
    }
    check(['verify','drill','restore'].includes(action),'Unknown backup command');
    if(action==='restore') {
      check(idPattern.test(arg||'') && isAbsolute(destination||''),'Provide an explicit backup ID and new absolute recovery directory');
      const parent=await realpath(dirname(destination));
      check(!inside(base,parent) && !inside(api,parent) && !inside(resolve(env.BACKUP_UPLOADS||join(api,'uploads')),parent),
        'Recovery must be separate from application, uploads and backup storage');
    }
    const id=arg || (await points(root))[0];
    check(idPattern.test(id||''),'No valid recovery point');
    await verify(join(root,id),id,action!=='verify',action==='restore'?destination:undefined);
  } finally {await rm(lock,{recursive:true});}
}
main().catch(error=>{
  report('failed',{action,reason:error.code || error.message});
  process.exitCode=1;
});
