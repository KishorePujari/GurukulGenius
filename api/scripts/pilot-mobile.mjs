import {execFileSync} from 'node:child_process';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {androidPath} from './pilot-sdk.mjs';
import {verifyAndroidAssets} from './check-android-assets.mjs';

process.env.PATH=androidPath(process.env);

const [origin,apk,app,variant='release']=process.argv.slice(2);
assert.ok(['staging','release'].includes(variant));
const namespace='com.evervictus.gurukulgenius';
const staging=variant==='staging';
const id=namespace+(staging?'.staging':'');
const run=(tool,...args)=>execFileSync(tool,args,{encoding:'utf8',timeout:60000,
  maxBuffer:32*1024*1024,stdio:['ignore','pipe','pipe']}).trim();
const digest=file=>createHash('sha256').update(readFileSync(file)).digest('hex');
function check(name,fn){
  try { console.log('PASS',name,fn()||''); }
  catch { console.error('BLOCKED',name);process.exitCode=1; }
}
if(!origin || !apk || !app || !URL.canParse(origin) || new URL(origin).origin!==origin ||
   !origin.startsWith('https://') || !new URL(origin).hostname.includes('.') ||
   /localhost|\.local$|\.invalid$|\.example$|\.test$|^127\./.test(new URL(origin).hostname)){
  console.error('Usage: npm run pilot:mobile -- https://gateway.domain release.apk Archive/Products/Applications/GurukulGenius.app');
  process.exit(1);
}
const android=resolve(apk),ios=resolve(app);
check('iOS production resources and hosted gateway',()=>run('/bin/sh',
  fileURLToPath(new URL('../../ios/check-release.sh',import.meta.url)),ios,origin));
check('Android production web assets',()=>verifyAndroidAssets(android));
check('Android signature and production signer fingerprint',()=>{
  const cert=run('apksigner','verify','--print-certs',android);
  const fingerprint=process.env.PILOT_ANDROID_CERT_SHA256?.toLowerCase();
  assert.match(fingerprint||'',/^[a-f0-9]{64}$/);
  assert.equal(cert.match(/Signer #1 certificate SHA-256 digest: ([a-f0-9]+)/i)?.[1].toLowerCase(),fingerprint);
  return digest(android);
});
check('Android package, non-debug build and messaging service',()=>{
  assert.equal(run('apkanalyzer','manifest','application-id',android),id);
  assert.equal(run('apkanalyzer','manifest','debuggable',android),'false');
  assert.match(run('apkanalyzer','manifest','print',android),/GGFirebaseMessagingService/);
  if(process.env.PILOT_BUILD) assert.equal(run('apkanalyzer','manifest','version-code',android),process.env.PILOT_BUILD);
  return run('apkanalyzer','manifest','version-code',android);
});
check('Android compiled gateway and Firebase resources',()=>{
  const code=run('apkanalyzer','dex','code','--class',namespace+'.MainActivity',android);
  assert.ok(code.includes('"'+origin+'"') && code.includes('"'+origin+'/index.html"'));
  assert.match(run('aapt2','dump','resources',android),/string\/google_app_id/);
});
const value=(file,key)=>run('plutil','-extract',key,'raw','-o','-',join(ios,file));
check('iOS signature, production push and distribution team',()=>{
  run('codesign','--verify','--deep','--strict',ios);
  const xml=run('codesign','-d','--entitlements',':-',ios);
  assert.match(xml,/<key>aps-environment<\/key>\s*<string>production<\/string>/);
  assert.doesNotMatch(xml,/<key>get-task-allow<\/key>\s*<true\s*\/>/);
  const team=process.env.PILOT_IOS_TEAM;
  assert.match(team||'',/^[A-Z0-9]{10}$/);
  assert.ok(xml.includes('<string>'+team+'.'+id+'</string>'));
});
check('iOS package, gateway and Firebase bundle',()=>{
  assert.equal(value('Info.plist','CFBundleIdentifier'),id);
  assert.equal(value('Info.plist','GGWebOrigin'),origin);
  assert.equal(value('GoogleService-Info.plist','BUNDLE_ID'),id);
  const project=value('GoogleService-Info.plist','PROJECT_ID');
  assert.equal(project.endsWith('-staging'),staging);
  if(process.env.GG_EXPECTED_PROJECT)assert.equal(project,process.env.GG_EXPECTED_PROJECT);
  assert.ok(run('aapt2','dump','resources',android).includes('"'+project+'"'));
  assert.equal(value('Info.plist','BGTaskSchedulerPermittedIdentifiers.0'),id+'.offline');
  assert.ok(value('GoogleService-Info.plist','GOOGLE_APP_ID'));
  if(process.env.PILOT_BUILD) assert.equal(value('Info.plist','CFBundleVersion'),process.env.PILOT_BUILD);
  return value('Info.plist','CFBundleVersion');
});
