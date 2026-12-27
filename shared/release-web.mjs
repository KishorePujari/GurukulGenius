import {readdirSync, lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync} from 'node:fs';
import {join, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
const require=createRequire(new URL('../api/package.json',import.meta.url));
const {transformSync,buildSync}=require('esbuild');
const leaflet=resolve(require.resolve('leaflet/package.json'),'..');
const vendor=new Map([['leaflet.js','dist/leaflet.js'],['leaflet.css','dist/leaflet.css'],
  ['leaflet-license.txt','LICENSE'],...['marker-icon','marker-icon-2x','marker-shadow','layers','layers-2x']
    .map(name=>['images/'+name+'.png','dist/images/'+name+'.png'])]);

const source = fileURLToPath(new URL('../web/', import.meta.url));
export const files = [...readFileSync(new URL('release-web.txt', import.meta.url), 'utf8').trim().split(/\r?\n/),...vendor.keys(),'offline-pdf.js'];
export const iosAssets=files;
const forbidden = /(?:^|[./_-])(?:dev|debug|test|demo|mock|fixture|sample|preview|sandbox|backup|local)(?:[./_-]|$)/i;

export function validateAsset(name, data) {
  if (!/^(?:[a-z0-9_-]+\.(?:html|js|css)|assets\/brand\/[a-z0-9_-]+\.(?:png|svg|webmanifest))$/.test(name)
      || forbidden.test(name)) throw Error('Unexpected release file: ' + name);
  if (/GG_DEV_TEST_USERS|dev_test_users|dev_login|access_debug|demo_login|\/auth\/demo\/|gg_nav_debug|Admin@123|DEV_ONLY|-----BEGIN .*PRIVATE KEY-----/i.test(data.toString('utf8')))
    throw Error('Development content in release asset: ' + name);
}

export function productionAsset(name) {
  if(name==='offline-pdf.js'){
    const dir=resolve(require.resolve('pdfjs-dist/package.json'),'..');
    const code=buildSync({stdin:{contents:`import * as worker from './legacy/build/pdf.worker.mjs';
      import * as pdf from './legacy/build/pdf.mjs';
      globalThis.pdfjsWorker=worker;globalThis.GGPdf=pdf;`,resolveDir:dir},
      bundle:true,write:false,minify:true,platform:'browser',format:'iife',target:['chrome100','safari16'],
      legalComments:'inline',charset:'utf8'}).outputFiles[0].text;
    if(/<\/script\s*>|sourceMappingURL=/i.test(code))throw Error('Unsafe PDF bundle');
    validateAsset(name,code);
    return Buffer.from(code);
  }
  if(vendor.has(name)){
    const raw=readFileSync(join(leaflet,vendor.get(name)));
    return name==='leaflet.js'?Buffer.from(raw.toString().replace(/\/\/# sourceMappingURL=.*$/m,'')):raw;
  }
  const path = join(source, name);
  if (!files.includes(name) || !lstatSync(path).isFile() || !realpathSync(path).startsWith(realpathSync(source) + sep))
    throw Error('Invalid web source: ' + name);
  let data = readFileSync(path);
  if (/\.(js|html)$/.test(name)) {
    let skip = false;
    const lines = data.toString('utf8').split('\n').filter(line => {
      const marker = /^(?:\/\/ (END_)?DEV_ONLY|<!-- (END_)?DEV_ONLY -->)$/.exec(line.trim());
      if (!marker) return !skip;
      if (skip !== Boolean(marker[1] || marker[2])) throw Error('Unbalanced development markers: ' + name);
      skip = !skip;
      return false;
    });
    if (skip) throw Error('Unclosed development block: ' + name);
    data = Buffer.from(lines.join('\n'));
  }
  validateAsset(name, data);
  if(name.endsWith('.html')){
    // Preserve inline spaces and whitespace inside textarea and pre elements.
    const html=data.toString().replace(/<!--[\s\S]*?-->/g,'').replace(/<pre\b[\s\S]*?<\/pre>|<textarea\b[\s\S]*?<\/textarea>|>\s*\n\s*</gi,
      match=>match.startsWith('>')?'><':match).trim();
    if(!html.includes('<head>'))throw Error('Missing mobile CSP insertion point: '+name);
    for(const [,asset] of html.matchAll(/(?:src|href)="(?:\.\/)?([\w./-]+\.(?:css|js|png|svg))"/g))
      if(!files.includes(asset))throw Error('Missing bundled dependency: '+name+' -> '+asset);
    data=Buffer.from(html);
  }
  if (/\.(js|css)$/.test(name)) {
    const loader=name.endsWith('.js')?'js':'css';
    // Classic scripts share globals. Never mangle properties or wrap the files as modules.
    data=Buffer.from(transformSync(data.toString(),{loader,minify:true,sourcemap:false,
      legalComments:'inline',charset:'utf8',target:['chrome100','safari16']}).code);
    validateAsset(name,data);
    if(/sourceMappingURL=|<\/script\s*>/i.test(data.toString()))throw Error('Unsafe script output: '+name);
  }
  return data;
}

export function packageWeb(destination,mobile=false) {
  // The build must create a fresh tree, never overlay last build's development files.
  mkdirSync(destination);
  const hashes={};
  for (const name of files) {
    let data = productionAsset(name);
    if(!mobile&&name==='config.js'&&process.env.FILE_DIRECT_UPLOAD==='true'){
      data=Buffer.concat([Buffer.from('window.GG_DIRECT_UPLOAD=true;\n'),data]);
    }
    const target = join(destination, name);
    mkdirSync(join(target, '..'), {recursive:true});
    writeFileSync(target, data, {flag:'wx'});
    hashes[name]=createHash('sha256').update(data).digest('hex');
  }
  if(mobile)writeFileSync(join(destination,'integrity.json'),JSON.stringify(hashes),{flag:'wx'});
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)){
  const [dir,mode]=process.argv.slice(2);
  if(mode==='pdf'){
    mkdirSync(dir,{recursive:true});
    writeFileSync(join(dir,'offline-pdf.js'),productionAsset('offline-pdf.js'));
  }else if(mode==='verify-ios'){
    const root=join(dir,'web');
    const hashes={};
    for(const name of files){
      const target=join(root,name),expected=productionAsset(name);
      if(!lstatSync(target).isFile() || !expected.equals(readFileSync(target)))throw Error('Unexpected bundled asset: '+name);
      hashes[name]=createHash('sha256').update(expected).digest('hex');
    }
    if(readFileSync(join(root,'integrity.json'),'utf8')!==JSON.stringify(hashes))throw Error('Invalid asset manifest');
    const expected=new Set([...files,'integrity.json']);
    for(const entry of readdirSync(root,{recursive:true})){
      const stat=lstatSync(join(root,entry));
      if(!stat.isDirectory() && (!stat.isFile()||!expected.has(entry)))throw Error('Unexpected resource: '+entry);
    }
  }else packageWeb(resolve(dir),mode==='mobile'||mode==='ios');
}
