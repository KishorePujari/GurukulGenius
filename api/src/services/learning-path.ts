import type {Question} from './lms.js';

type Evidence={topic:string;prompt:string;kind:string;item:string;correct:boolean};
type Activity={id:string;kind:string;topic:string;state:string;expired:boolean;attempts:number;topics:string[]};
const normalize=(s:string)=>s.trim().toLowerCase().replace(/\s+/g,' ');
const levels=['Foundation','Standard','Advanced'];

export function mastery(rows:Evidence[]){
  const groups=new Map<string,{topic:string;diagnostic?:string;baseline:Map<string,boolean>;recent:Map<string,boolean>}>();
  for(const row of rows){
    const key=normalize(row.topic),prompt=normalize(row.prompt);
    if(!groups.has(key))groups.set(key,{topic:row.topic,baseline:new Map(),recent:new Map()});
    const g=groups.get(key)!;
    if(row.kind==='Diagnostic'){
      if(g.diagnostic!==row.item){
        g.diagnostic=row.item;
        g.baseline.clear();
        g.recent.clear();
      }
      g.baseline.set(prompt,row.correct);
    }
    g.recent.delete(prompt);
    g.recent.set(prompt,row.correct);
  }
  const count=(answers:boolean[])=>answers.filter(Boolean).length;
  return Array.from(groups,([key,g])=>{
    const sample=Array.from(g.recent.values()).slice(-10);
    const correct=count(sample),total=sample.length,percent=Math.round(100*correct/total);
    const baseline=g.baseline.size?Math.round(100*count([...g.baseline.values()])/g.baseline.size):null;
    const level=percent<60?'Review':total<3?'Building evidence':percent<80?'Developing':'Mastered';
    const difficulty=levels[percent<60?0:level==='Mastered'?2:1];
    return {key,topic:g.topic,correct,total,percent,baseline,level,difficulty,recent:g.recent};
  }).sort((a,b)=>a.percent-b.percent||a.total-b.total);
}

type Topics=ReturnType<typeof mastery>;
export function learningPath(topics:Topics,items:Activity[]){
  const live=items.filter(i=>i.state==='Published'&&!i.expired);
  const tests=live.filter(i=>['Adaptive','Practice'].includes(i.kind)&&i.attempts<10)
    .sort((a,b)=>Number(b.kind==='Adaptive')-Number(a.kind==='Adaptive')||a.attempts-b.attempts);
  return topics.map(({recent,key,...stats})=>{
    const resource=stats.level==='Mastered'?undefined:live.find(i=>
      ['Reading','Worksheet','Document','Video'].includes(i.kind)&&normalize(i.topic)===key);
    const practice=tests.find(i=>i.topics.some(t=>normalize(t)===key));
    return {...stats,resource:resource?.id,practice:practice?.id};
  });
}

// Prioritize weak topics, then unseen questions near the target difficulty.
// Within a round, cover each available topic before repeating one.
export function choose(pool:Question[],topics:Topics){
  const byKey=new Map(topics.map(t=>[t.key,t]));
  const candidates=pool.map((q,index)=>{
    const key=normalize(q.topic),t=byKey.get(key),prompt=normalize(q.prompt);
    const last=t?[...t.recent.keys()].indexOf(prompt):-1;
    return {index,key,last,percent:t?.percent??50,seen:Number(last>=0),
      distance:Math.abs(levels.indexOf(q.difficulty)-levels.indexOf(t?.difficulty??'Standard'))};
  });
  const used=new Map<string,number>(),selected:number[]=[];
  const times=(key:string)=>used.get(key)??0;
  while(candidates.length&&selected.length<5){
    candidates.sort((a,b)=>times(a.key)-times(b.key)||a.percent-b.percent||a.seen-b.seen||
      a.distance-b.distance||a.last-b.last||a.index-b.index);
    const next=candidates.shift()!;
    selected.push(next.index);
    used.set(next.key,times(next.key)+1);
  }
  return selected;
}
