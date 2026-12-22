import {z} from 'zod';

const text=z.string().trim().min(1).max(240);
export const skill=z.object({
  title:text.max(140),
  topic:z.enum(['Communication','Critical thinking','Financial literacy','Emotional intelligence','Digital safety']),
  scenario:text.max(1200),choices:z.array(text).length(3),correct:z.number().int().min(0).max(2),
  explanation:text.max(600),task:text.max(600),criteria:z.array(text).length(2)
}).refine(p=>[p.choices,p.criteria].every(values=>new Set(values.map(v=>v.toLowerCase())).size===values.length),
  'Use distinct choices and distinct assessment criteria.');
export const reflection=z.object({choice:z.number().int().min(0).max(2),reflection:text.min(5).max(1500)});
export const assessment=z.object({ratings:z.array(z.number().int().min(0).max(2)).length(2),feedback:text.max(800)});
