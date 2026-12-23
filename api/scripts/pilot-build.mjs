import {execFileSync} from 'node:child_process';
import {existsSync,readFileSync,mkdirSync,mkdtempSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {androidPath} from './pilot-sdk.mjs';
import {homedir} from 'node:os';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../../',import.meta.url));
const android=join(root,'android'),ios=join(root,'ios');
const {PILOT_STORE_PASSWORD:store,PILOT_KEY_PASSWORD:key,...env}=process.env;
const {PILOT_BUILD:build,PILOT_IOS_TEAM:team,PILOT_KEYSTORE:ks,PILOT_KEY_ALIAS:alias}=env;
env.PATH=androidPath(env);
const checkOnly=process.argv[2]==='--check';
const origin=process.argv[checkOnly?3:2] || env.PILOT_ORIGIN;
const androidConfig=join(android,'app/google-services.json'),appleConfig=join(ios,'GoogleService-Info.plist');
const id='com.evervictus.gurukulgenius';
const errors=[];
function requireSetting(ok,label){if(!ok) errors.push(label);}
requireSetting(/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}$/.test(origin) && URL.canParse(origin) &&
  new URL(origin).origin===origin && !/\.(invalid|example|test|local|localhost)$/.test(origin),'Central HTTPS gateway origin');
requireSetting(/^[1-9]\d{0,8}$/.test(build||''),'PILOT_BUILD');
requireSetting(/^[A-Z0-9]{10}$/.test(team||''),'PILOT_IOS_TEAM');
requireSetting(ks?.startsWith('/') && existsSync(ks),'PILOT_KEYSTORE (absolute path to signing keystore)');
requireSetting(alias,'PILOT_KEY_ALIAS');
requireSetting(store,'PILOT_STORE_PASSWORD');
requireSetting(key,'PILOT_KEY_PASSWORD');
requireSetting(/^[a-f0-9]{64}$/i.test(env.PILOT_ANDROID_CERT_SHA256||''),'PILOT_ANDROID_CERT_SHA256');
requireSetting(existsSync(androidConfig),'android/app/google-services.json');
requireSetting(existsSync(appleConfig),'ios/GoogleService-Info.plist');
for(const tool of ['xcodebuild','apksigner','apkanalyzer','aapt2','zipalign','codesign']){
  try{execFileSync('which',[tool],{env,stdio:'ignore'});}catch{errors.push(tool+' on PATH');}
}
if(errors.length){
  for(const error of errors)console.error('BLOCKED:',error);
  console.error('Setup: specs/modules/instituion_onboarding/pilot.md (Mobile releases)');
  process.exit(1);
}
function run(tool,args,cwd=root,extra={}){
  execFileSync(tool,args,{cwd,env:{...env,...extra},stdio:'inherit'});
}
const config=JSON.parse(readFileSync(androidConfig,'utf8'));
const field=name=>execFileSync('plutil',['-extract',name,'raw','-o','-',appleConfig],{encoding:'utf8'}).trim();
if(!config.client?.some(c=>c.client_info?.android_client_info?.package_name===id) ||
   field('BUNDLE_ID')!==id || !config.project_info?.project_id || field('PROJECT_ID')!==config.project_info.project_id)
  throw Error('Use matching Firebase project and application identifiers.');
if(checkOnly){
  console.log('Tools, required inputs and Firebase identifiers checked. Signing and device tests still required.');
  process.exit(0);
}
process.umask(0o077);
const parent=join(homedir(),'GurukulPilot');
mkdirSync(parent,{recursive:true});
const out=mkdtempSync(join(parent,build+'-'));
console.log('Candidate workspace (not approved for installation):',out);
run('./gradlew',[':app:assembleRelease',':app:testReleaseUnitTest','-PAPI_ROOT='+origin,
  '-PWEB_BASE_URL='+origin+'/index.html','-PPILOT_BUILD='+build],android);
const unsigned=join(android,'app/build/outputs/apk/release/app-release-unsigned.apk');
run(process.execPath,[join(root,'api/scripts/check-android-assets.mjs'),unsigned]);
const apk=join(out,'pilot.apk');
run('zipalign',['-c','4',unsigned]);
run('apksigner',['sign','--ks',ks,'--ks-key-alias',alias,'--ks-pass','env:PILOT_STORE_PASSWORD',
  '--key-pass','env:PILOT_KEY_PASSWORD','--out',apk,unsigned],out,{PILOT_STORE_PASSWORD:store,PILOT_KEY_PASSWORD:key});
const archive=join(out,'Pilot.xcarchive'),dest=join(out,'export');
run('xcodebuild',['-project','GurukulGenius.xcodeproj','-scheme','GurukulGenius','-configuration','Release',
  '-destination','generic/platform=iOS','-archivePath',archive,'DEVELOPMENT_TEAM='+team,
  'CURRENT_PROJECT_VERSION='+build,'GG_WEB_ORIGIN='+origin,'archive'],ios);
run('/bin/sh',['check-release.sh',join(archive,'Products/Applications/GurukulGenius.app'),origin],ios);
run('xcodebuild',['-exportArchive','-archivePath',archive,'-exportOptionsPlist','PilotExport.plist','-exportPath',dest],ios);
const ipa=readdirSync(dest).find(name=>name.endsWith('.ipa'));
if(!ipa) throw Error('Expected a locally exported signed IPA.');
run('ditto',['-x','-k',join(dest,ipa),out]);
run(process.execPath,[join(root,'api/scripts/pilot-mobile.mjs'),origin,apk,join(out,'Payload/GurukulGenius.app')]);
console.log('Artifact checks passed. Physical-device acceptance still required:',apk,join(dest,ipa));
