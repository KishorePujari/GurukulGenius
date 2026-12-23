import type {Cohort,evidence} from '../repositories/device-intelligence.js';

// Extrapolate only to profiles similar to the reporting population.
function forecast(n:number,errors:number){
  if(n<20)return null;
  const p=errors/n,z=1.96;
  const upper=(p+z*z/(2*n)+z*Math.sqrt((p*(1-p)+z*z/(4*n))/n))/(1+z*z/n);
  return {expected:Math.round(1000*p)/10,upper:Math.min(100,Math.ceil(upper*100))};
}

export function assess(counts:Awaited<ReturnType<typeof evidence>>,global:boolean){
  const {attempts,successes,samples,unhealthy,cohorts,failures,fresh}=counts;
  const projection=forecast(attempts,attempts-successes);
  const flagged=cohorts.filter(c=>c.errors*5>=c.attempts);
  const incompatible=flagged.filter(c=>c.errors>=5&&c.schools>=(global?2:1));
  const health=samples>=20&&unhealthy*100>samples*2;
  const level=incompatible.length||failures>=5&&failures*5>=samples||projection&&projection.expected>=20?'High':
    flagged.length||health||projection&&projection.expected>2?'Elevated':
    !projection||!fresh||global&&counts.successful_schools<2?'Insufficient evidence':'Low';
  const advice=flagged.length?'Test the flagged device builds separately before expanding.':
    health?'Investigate serious device issues before expanding.':
    level==='Insufficient evidence'?'Collect more recent outcomes from eligible profiles.':
    level==='Low'?'Continue observation. Advance only after the stability checks pass.':
    'Hold expansion and investigate feature failures.';
  return {level,projection,advice,flagged,incompatible};
}

export function mergeExclusions(existing:Cohort[],incoming:Cohort[]){
  const result=existing.slice();
  for(const c of incoming){
    if(result.length>=32)break;
    if(!result.some(x=>x.platform===c.platform&&x.maker===c.maker&&x.os===c.os&&x.build===c.build))
      result.push(c);
  }
  return result;
}
