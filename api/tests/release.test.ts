import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,symlink,realpath,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {switchRelease} from '../scripts/release-switch.mjs';

test('release switch rejects preflight, compensates failed readiness and supports manual rollback',async()=>{
  const root=await realpath(await mkdtemp(join(tmpdir(),'release-')));
  try{
    const a='a'.repeat(40),b='b'.repeat(40);
    const dir=(id:string)=>join(root,'releases',id);
    for(const id of [a,b]){
      await mkdir(dir(id),{recursive:true});
      await writeFile(join(dir(id),'RELEASE'),id);
    }
    const current=()=>realpath(join(root,'current'));
    await symlink(dir(a),join(root,'current'));
    let starts=0;
    const hooks={preflight(){},restart(){starts++},async check(id:string){assert.equal(await current(),dir(id));}};
    await assert.rejects(switchRelease(root,()=>dir(b),{...hooks,preflight(){throw Error('schema');}}),/schema/);
    assert.equal(starts,0);
    await assert.rejects(switchRelease(root,()=>dir(b),{...hooks,async check(id:string){
      if(id===b)throw Error('unhealthy');await hooks.check(id);
    }}),/restored and verified/);
    assert.equal(starts,2);
    assert.equal(await current(),dir(a));
    await switchRelease(root,()=>dir(b),hooks);
    assert.equal(await current(),dir(b));
    await assert.rejects(switchRelease(root,()=>dir(a),{...hooks,async check(id:string){
      if(id===a)throw Error('temporary failure');await hooks.check(id);
    }}),/restored and verified/);
    assert.equal(await current(),dir(b));
    assert.equal(await realpath(join(root,'previous')),dir(a));
    await switchRelease(root,()=>join(root,'previous'),hooks);
    assert.equal(await current(),dir(a));
    await assert.rejects(switchRelease(root,()=>dir(b),{...hooks,restart(){throw Error('service down');}}),/CRITICAL/);
    assert.equal(await current(),dir(a));
    await mkdir(join(root,'.deployment'));
    await assert.rejects(switchRelease(root,()=>dir(b),hooks),/EEXIST/);
  }finally{await rm(root,{recursive:true,force:true});}
});
