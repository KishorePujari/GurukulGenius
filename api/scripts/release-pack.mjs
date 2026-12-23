import {execFileSync} from 'node:child_process';
import {mkdtemp,writeFile,rm,cp,mkdir,readdir,lstat} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {createHash} from 'node:crypto';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
import {packageWeb} from '../../shared/release-web.mjs';

const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.match(sha,/^[a-f0-9]{40}$/);
const output=resolve(process.argv[2]||'release');
const work=await mkdtemp(join(tmpdir(),'gg-pack-'));
try {
  await mkdir(output,{recursive:true});
  await mkdir(join(work,'api'));
  const copy=async path=>cp(path,join(work,'api',path),{recursive:true,filter:async file=>{
    const info=await lstat(file);
    assert.ok(!info.isSymbolicLink(),'Unexpected release symlink');
    return info.isDirectory() || (!file.split('/').pop().startsWith('.') && /\.(?:ts|mjs|json|sql|css|js|html|png|jpg|jpeg|svg|webp|woff2?|ico|gif|webmanifest)$/i.test(file));
  }});
  for(const file of ['package.json','package-lock.json','tsconfig.json','src','sql/migrations'])await copy(file);
  packageWeb(join(work,'web'));
  for(const name of ['monitor.ts','notifications-queue-worker.ts','billing-worker.ts','fee-payments.ts','recovery.mjs','migrate.ts'])
    await copy('scripts/'+name);
  execFileSync(process.execPath,['node_modules/typescript/bin/tsc','-p','tsconfig.json','--outDir',join(work,'api/dist')],{stdio:'inherit'});
  const migrations=(await readdir('sql/migrations')).filter(n=>n.endsWith('.sql')).sort();
  await writeFile(join(work,'SCHEMA'),migrations.at(-1)+'\n');
  await writeFile(join(work,'RELEASE'),sha+'\n');
  const archive=join(output,'release.tar.gz');
  execFileSync('tar',['-czf',archive,'-C',work,'api','web','RELEASE','SCHEMA'],{env:{...process.env,COPYFILE_DISABLE:'1'}});
  const hash=createHash('sha256');
  for await(const chunk of createReadStream(archive))hash.update(chunk);
  const digest=hash.digest('hex');
  await writeFile(join(output,'SHA256SUMS'),digest+'  release.tar.gz\n');
  console.log('Packaged',sha,digest);
}finally{await rm(work,{recursive:true,force:true});}
