import type {Field,Template} from '../repositories/registration-catalogue.js';

export function templateFor(templates:Template[],state?:string|null){
  const value=state?.trim().replace(/\s+/g,' ').toLowerCase();
  return templates.find(t=>t.aliases.some(a=>a.toLowerCase()===value)) ?? templates.find(t=>t.code==='IN')!;
}
export function fieldsFor(fields:Field[],code:string){
  return fields.filter(f=>f.regions.includes('IN')||f.regions.includes(code)).map(f=>{
    const {overrides,regions,...details}=f;
    const recommendation=overrides[code]??overrides.IN??f.recommendation;
    return {...details,recommendation,stateSpecific:!regions.includes('IN')||code in overrides && code!=='IN'};
  });
}

export function admissionRequired(key:string,requested:boolean,visible:boolean,editable:boolean){
  return requested && visible && editable &&
    !/^(governmentIds\.|consent\.apaar|academic\.tc(Number|Date))|aadhaar|\.pan$|^apaar$|^pen$/i.test(key);
}
