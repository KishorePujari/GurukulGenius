import {existsSync,readFileSync,readdirSync} from 'node:fs';
import {homedir} from 'node:os';
import {join,delimiter,isAbsolute} from 'node:path';

export function androidPath(env){
  const properties=new URL('../../android/local.properties',import.meta.url);
  const local=existsSync(properties)?readFileSync(properties,'utf8').match(/^sdk\.dir\s*=\s*(.+)$/m)?.[1].trim():null;
  const sdk=[env.ANDROID_HOME,env.ANDROID_SDK_ROOT,local,join(homedir(),'Library/Android/sdk')]
    .find(dir=>dir && isAbsolute(dir) && existsSync(join(dir,'build-tools')));
  if(!sdk)return env.PATH;
  const base=join(sdk,'build-tools');
  const tools=readdirSync(base).filter(v=>/^\d+\.\d+\.\d+$/.test(v))
    .sort((a,b)=>b.localeCompare(a,'en',{numeric:true}))
    .find(v=>['aapt2','zipalign','apksigner'].every(tool=>existsSync(join(base,v,tool))));
  return [...new Set([env.PATH,tools && join(base,tools),join(sdk,'cmdline-tools/latest/bin'),
    join(sdk,'platform-tools')].filter(Boolean))].join(delimiter);
}
