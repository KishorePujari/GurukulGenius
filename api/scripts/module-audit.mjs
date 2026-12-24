import {readdirSync,readFileSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

const root=fileURLToPath(new URL('../../',import.meta.url));
const modules=join(root,'specs/modules');
const read=file=>readFileSync(join(root,file),'utf8');
// Primary entry points, not an assertion that all functionality lives in these files.
const entry={
  academics:'academic_planning academics planning timetable',accounting_core:'expense_books fees',
  accreditation:'accreditation accreditation',ai_platform:'lms lms bot',alumni:'alumni alumni',
  attendance:'attendance_take attendance',authentication:'index auth',circulars:'circulars_feed circulars',
  communication:'notifications_communication notifications family',communication_notifications:'notifications_communication notifications',
  dashboards:'dashboard dashboard executive',demo_mode:'demo_login auth',digital_notice_board:'notice_board notices',
  exams:'marks_entry exams',expense_management:'expense_books fees',facilities:'facilities facilities',
  fees:'fees_collections fees',fees_payroll:'payroll_processing payroll fees',finance_analytics:'finance_dashboard fees executive',
  giving:'giving giving public-giving',governance:'governance governance',guru_workspace:'dashboard bot',
  health_records:'school_health school-health',homework:'manage_homework homework',hostel:'hostel hostel',
  instituion_onboarding:'onboarding institution-onboarding',institution_campus:'campus_management institution',
  institution_management:'institution_management institution',library:'manage_library library',
  lms_ai_learning:'lms lms',master_data:'subjects_master masters',navigation:'dashboard dashboard',
  notifications:'personal_settings notifications recipient-preferences',platform_settings:'platform_health health',
  software_capabilities:'capability_registry software-capabilities',staff_hr:'staff_attendance hr-staff payroll',
  store_management:'school_store store',students:'students students enrollment',support_ticketing:'support support',
  surveys:'surveys surveys',tasks:'dashboard dashboard hr-staff',transport:'transport transport',
  users_rbac:'rbac_matrix security',visitor_management:'visitor visitor',workflows:'workflow_approvals hr-staff'
};
const offline={
  attendance:'Teacher register',homework:'Drafts and family feed with bounded attachments',digital_notice_board:'Read and acknowledge saved notices and attachment bundles',
  support_ticketing:'New tickets, replies, escalation and reopening',governance:'Campus records and inspection findings',
  accreditation:'Campus review cycles, draft indicators and assessments without evidence',
  facilities:'Reports, assignment and work progress',
  academics:'Timetable and lesson entries',exams:'Draft marks',transport:'Boarding records',hostel:'Roll call',
  library:'Issue, return, renew',store_management:'Kit handover and asset/stock observations',communication:'Private drafts',
  authentication:'Previously authorized unlock only'
};
const normalize=s=>s.replace(/\{[^}]+\}|:[\w]+/g,':id').replace(/\/$/,'');
const routes=src=>[...src.matchAll(/\.(get|post|put|patch|delete)\(\s*['"`]([^'"`]+)['"`]/gi)]
  .map(m=>[m[1].toUpperCase(),normalize(m[2])]);
const folders=readdirSync(modules,{withFileTypes:true}).filter(d=>d.isDirectory()).map(d=>d.name).sort();
console.log('# Phase 99: functional review index\n');
console.log('Generated with `npm --prefix api run --silent audit:modules`. '+folders.length+' module folders. This is static triage, not acceptance sign-off. The route check compares literal HTTP methods and path suffixes in primary routers; aliases, dynamic dispatch and different contracts require manual review. Offline entries are partial, not full module support.\n');
console.log('| Module | Requirements | Primary screen | API matches / documented | Offline scope |');
console.log('|---|---|---|---|---|');
const details=[];
for(const folder of folders){
  const dir='specs/modules/'+folder;
  const docs=readdirSync(join(root,dir),{recursive:true}).filter(f=>f.endsWith('.md')).sort();
  const criteria=docs.includes('acceptance_criteria.md');
  const [screen,...routers]=(entry[folder]||'').split(' ');
  const file='web/'+screen+'.html';
  const sources=routers.map(r=>'api/src/routes/'+r+'.ts');
  const missing=[file,...sources].filter(f=>!existsSync(join(root,f)));
  if(!screen||missing.length||!docs.length){console.error('Review mapping:',folder,missing);process.exitCode=1;continue;}
  const methods=sources.flatMap(f=>routes(read(f)));
  const contracts=new Set();
  for(const doc of docs){
    for(const m of read(dir+'/'+doc).matchAll(/\b(GET|POST|PUT|PATCH|DELETE)\s+(\/[\w{}:/.-]+)/g))
      contracts.add(m[1]+' '+normalize(m[2]));
  }
  const unmatched=[...contracts].filter(s=>{
    const [verb,path]=s.split(' ');
    return !methods.some(([method,suffix])=>method===verb&&suffix&&(path===suffix||path.endsWith(suffix)));
  });
  const target=criteria?dir+'/acceptance_criteria.md':dir;
  const label=criteria?(folder==='instituion_onboarding'?'Contract only':'Criteria'):'No criteria file';
  console.log('| ['+folder+'](../'+dir+') | ['+label+'](../'+target+') | ['+screen+'](../'+file+') | '+
    (contracts.size?(contracts.size-unmatched.length)+' / '+contracts.size:'Not measured')+' | '+(offline[folder]||'Not verified')+' |');
  if(unmatched.length)details.push('**'+folder+'** ('+sources.map(f=>'['+f.split('/').pop()+'](../'+f+')').join(', ')+'): '+
    unmatched.map(x=>'`'+x+'`').join(', '));
}
console.log('\n## Contract differences to investigate\n\n'+details.join('\n\n'));
