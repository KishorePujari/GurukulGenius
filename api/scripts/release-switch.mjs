import {execFileSync} from 'node:child_process';
import {mkdir,readFile,realpath,rename,rm,symlink,mkdtemp} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
import {setTimeout as wait} from 'node:timers/promises';
import assert from 'node:assert/strict';

async function identify(root,path){
  const dir=await realpath(path);
  const id=(await readFile(join(dir,'RELEASE'),'utf8')).trim();
  assert.match(id,/^[0-9a-f]{40}$/);
  assert.equal(dir,join(root,'releases',id));
  return {dir,id};
}
async function point(root,name,target){
  const temp=join(root,'.switch-'+randomUUID());
  await symlink(target,temp);
  await rename(temp,join(root,name));
}
export async function switchRelease(root,select,hooks){
  root=await realpath(root);
  const lock=join(root,'.deployment');
  await mkdir(lock);
  try{
    const old=await identify(root,join(root,'current'));
    const candidate=await identify(root,await select(root));
    assert.notEqual(old.id,candidate.id);
    await hooks.check(old.id);
    await hooks.preflight(candidate.dir,old.dir);
    await point(root,'current',candidate.dir);
    try{
      await hooks.restart();
      await hooks.check(candidate.id);
      await point(root,'previous',old.dir);
    }catch(error){
      await point(root,'current',old.dir);
      try{
        await hooks.restart();
        await hooks.check(old.id);
      }catch{
        throw Error('CRITICAL: previous release selected but recovery readiness failed. Fence traffic and inspect services.');
      }
      throw Error('Activation failed; previous release restored and verified',{cause:error});
    }
    console.log('Activated',candidate.id,'previous',old.id);
  }finally{await rm(lock,{recursive:true});}
}

async function main(){
  const [action,artifact,sha]=process.argv.slice(2);
  assert.ok(['deploy','rollback'].includes(action));
  const root=await realpath(process.env.DEPLOY_ROOT||'/srv/gg');
  const port=Number(process.env.DEPLOY_PORT||3000);
  assert.ok(Number.isInteger(port)&&port>0&&port<65536);
  const hook=(name,...args)=>execFileSync(join(root,'hooks',name),args,{stdio:'inherit',timeout:90000,cwd:root});
  await switchRelease(root,async()=>{
    if(action==='rollback')return join(root,'previous');
    assert.match(sha,/^[0-9a-f]{40}$/);
    execFileSync('sha256sum',['--check','SHA256SUMS'],{cwd:artifact,stdio:'inherit'});
    const releases=join(root,'releases');
    const stage=await mkdtemp(join(releases,'.staging-'));
    const dest=join(releases,sha);
    try{
      execFileSync('tar',['-xzf',resolve(artifact,'release.tar.gz'),'-C',stage,'--no-same-owner']);
      assert.equal((await readFile(join(stage,'RELEASE'),'utf8')).trim(),sha);
      execFileSync('npm',['ci','--include=dev','--ignore-scripts','--no-audit'],{cwd:join(stage,'api'),stdio:'inherit'});
      await symlink(await realpath(join(root,'shared/uploads')),join(stage,'api/uploads'));
      await rename(stage,dest);
      return dest;
    }finally{await rm(stage,{recursive:true,force:true});}
  },{
    preflight:(next,old)=>hook('preflight',next,old),
    restart:()=>hook('restart'),
    async check(id){
      for(let i=0;i<20;i++){
        try{
          const response=await fetch('http://127.0.0.1:'+port+'/v1/ready',{signal:AbortSignal.timeout(2000),redirect:'error'});
          const ready=await response.json();
          if(response.ok && ready.ok && ready.db==='up' && ready.release===id)return;
        }catch{/* Process may still be starting. */}
        await wait(1000);
      }
      throw Error('Readiness failed for '+id);
    }
  });
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)await main();
