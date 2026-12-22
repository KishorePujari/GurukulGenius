import {randomBytes} from 'node:crypto';
import {writeFile} from 'node:fs/promises';

// Development only. Never overwrite a key that may already protect records.
if ((process.env.NODE_ENV || 'development') !== 'development' || process.env.HEALTH_RECORD_SECRET)
  throw Error('Use the configured environment key.');
await writeFile(new URL('../.env.health', import.meta.url),
  'HEALTH_RECORD_SECRET=' + randomBytes(32).toString('hex') + '\n', {flag:'wx',mode:0o600});
console.log('Created local development key. Keep a secure backup of api/.env.health.');
