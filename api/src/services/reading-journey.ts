import {z} from 'zod';
import {SetupConflict} from '../repositories/onboarding.js';

const normalize=(v:string)=>v.normalize('NFC').trim().toLowerCase().normalize('NFC');
const word=z.string().trim().min(1).max(64).regex(/^\p{L}[\p{L}\p{M}'’-]*$/u);
export const settings=z.object({
  language:z.string().regex(/^[a-z]{2,3}(-[A-Z]{2})?$/).default('en-IN'),
  glossary:z.array(z.object({word,meaning:z.string().trim().min(1).max(240)})).max(30).default([]),
  checks:z.array(z.string().uuid()).max(10).default([])
});
export function vocabulary(text:string,glossary:z.infer<typeof settings>['glossary']){
  const sentences=text.normalize('NFC').split(/(?<=[.!?।])\s+|\n+/u);
  const entries=new Map<string,{word:string;meaning:string;example:string}>();
  for(const sentence of sentences){
    for(const m of sentence.matchAll(/\p{L}[\p{L}\p{M}'’-]*/gu)){
      const key=normalize(m[0]);
      if(!entries.has(key)&&m[0].length<=64)entries.set(key,{word:m[0],meaning:'',
        example:sentence.slice(Math.max(0,m.index!-90),m.index!+m[0].length+90)});
    }
  }
  if(!glossary.length){
    const all=[...entries.values()];
    const longer=all.filter(e=>e.word.length>=4);
    return (longer.length?longer:all).slice(0,30);
  }
  const seen=new Set<string>();
  return glossary.map(g=>{
    const key=normalize(g.word),entry=entries.get(key);
    if(!entry||seen.has(key))throw new SetupConflict('Use distinct vocabulary words from this passage.');
    seen.add(key);
    return {...entry,...g};
  });
}

type RecordCard={tries:number;streak:number;last:number};
export function initial(words:number){
  return {words,percent:0,mastered:0,cards:Array.from({length:words},():RecordCard=>({tries:0,streak:0,last:0})),
    spelling:null as string|null,comprehension:null as string|null};
}
type State=ReturnType<typeof initial>;
export function queue(state:State){
  const priority=(c:RecordCard)=>c.streak>=3?3:!c.tries?1:c.streak===0?0:2;
  return state.cards.map((_,i)=>i).sort((i,j)=>{
    const a=state.cards[i],b=state.cards[j];
    return priority(a)-priority(b)||a.last-b.last||i-j;
  });
}
export const activity=z.discriminatedUnion('exercise',[
  z.object({exercise:z.literal('bookmark'),percent:z.number().int().min(1).max(100)}),
  z.object({exercise:z.literal('spell'),spellings:z.array(z.string().trim().min(1).max(80)).min(1).max(5)}),
  z.object({exercise:z.literal('check'),answers:z.array(z.number().int()).min(1).max(10)})
]);
export function spell(state:State,bank:{word:string}[],spellings:string[],revision:number){
  const indices=queue(state).slice(0,5);
  if(spellings.length!==indices.length)throw new SetupConflict('Complete the spelling round.');
  const results=indices.map((index,i)=>{
    const card=state.cards[index],answer=bank[index].word;
    const correct=normalize(spellings[i])===normalize(answer);
    card.last=revision+1;
    card.tries++;
    card.streak=correct?card.streak+1:0;
    return {answer,correct};
  });
  state.mastered=state.cards.filter(c=>c.streak>=3).length;
  state.spelling=results.filter(r=>r.correct).length+' / '+results.length;
  return results;
}
