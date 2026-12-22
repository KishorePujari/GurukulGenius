import {randomBytes} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import dotenv from 'dotenv';

dotenv.config({path:fileURLToPath(new URL('../.env',import.meta.url))});
if ((process.env.NODE_ENV || 'development') !== 'development' || process.env.STUDENT_PII_SECRET)
  throw Error('Use the configured environment key.');
await writeFile(new URL('../.env.students',import.meta.url),
  'STUDENT_PII_SECRET='+randomBytes(32).toString('hex')+'\n',{flag:'wx',mode:0o600});
console.log('Created local development key. Back up api/.env.students securely.');
