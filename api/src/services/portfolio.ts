import {z} from 'zod';
const text=z.string().trim().min(1);
export const entry=z.object({
  category:z.enum(['Achievement','Extracurricular','Certificate','Skill','Behaviour']),
  title:text.max(140),occurred:z.string().date(),description:text.max(1200),
  next:z.string().trim().max(400).default(''),
  level:z.enum(['Emerging','Developing','Proficient','Advanced']).optional(),
  issuer:text.max(140).optional(),reference:text.max(100).optional(),
  url:text.max(2048).url().refine(v=>{
    if(!URL.canParse(v))return false;
    const u=new URL(v);
    return u.protocol==='https:'&&!u.username&&!u.password;
  },'Use an HTTPS evidence link without credentials.').optional()
}).refine(p=>p.category!=='Certificate'||p.issuer,'Certificates require an issuer.')
  .refine(p=>p.category!=='Skill'||p.level,'Choose a skill level.');
export type Entry=z.infer<typeof entry>;
