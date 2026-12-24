import dotenv from 'dotenv';

if(!process.env.DEPLOY_ENV)dotenv.config();
if ((process.env.NODE_ENV || 'development') === 'development' && !process.env.DEPLOY_ENV) {
  const local = dotenv.config({path: '.env.firebase', processEnv: {}}).parsed;
  for (const key of ['GOOGLE_APPLICATION_CREDENTIALS', 'FIREBASE_PUSH']) {
    if (local?.[key] && process.env[key] === undefined) process.env[key] = local[key];
  }
}
if (!process.env.DEPLOY_ENV && !process.env.STUDENT_PII_SECRET && (process.env.NODE_ENV || 'development') === 'development') {
  const local = dotenv.config({path: '.env.students', processEnv: {}}).parsed;
  if (local?.STUDENT_PII_SECRET) process.env.STUDENT_PII_SECRET = local.STUDENT_PII_SECRET;
}
if (!process.env.DEPLOY_ENV && !process.env.HEALTH_RECORD_SECRET && (process.env.NODE_ENV || 'development') === 'development') {
  const local = dotenv.config({path: '.env.health', processEnv: {}}).parsed;
  if (local?.HEALTH_RECORD_SECRET) process.env.HEALTH_RECORD_SECRET = local.HEALTH_RECORD_SECRET;
}

export const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: Number(process.env.PORT || 8080),
  DATABASE_URL: process.env.DATABASE_URL || '',
  JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET || 'replace-me',
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || 'replace-me-refresh',
  STUDENT_PII_SECRET: process.env.STUDENT_PII_SECRET || '',
  WEBHOOK_SIGNATURE_SECRET: process.env.WEBHOOK_SIGNATURE_SECRET || '',
  ACCESS_TOKEN_TTL: process.env.ACCESS_TOKEN_TTL || '15m',
  REFRESH_TOKEN_TTL_DAYS: Number(process.env.REFRESH_TOKEN_TTL_DAYS || 30),
  OTP_TTL_MINUTES: Number(process.env.OTP_TTL_MINUTES || 5),
  AUTH_DEBUG_HINTS: String(process.env.AUTH_DEBUG_HINTS || (process.env.NODE_ENV === 'production' ? 'false' : 'true')).toLowerCase() === 'true',
  DEMO_MODE_ENABLED: String(process.env.DEMO_MODE_ENABLED || (process.env.NODE_ENV==='production'?'false':'true')).toLowerCase() === 'true',
  DEMO_INSTITUTION_CODE: String(process.env.DEMO_INSTITUTION_CODE || 'GURU').trim().toUpperCase(),
  DEMO_PUBLIC_ROLE_CODES: String(process.env.DEMO_PUBLIC_ROLE_CODES || 'PARENT,TEACHER,PRINCIPAL,SUPER_ADMIN')
    .split(',')
    .map((code) => String(code || '').trim().toUpperCase())
    .filter(Boolean),
  CORS_ORIGIN: process.env.CORS_ORIGIN || '*',
  NOTIF_PROVIDER_MODE: process.env.NOTIF_PROVIDER_MODE || 'mock',
  FIREBASE_PUSH: process.env.FIREBASE_PUSH === 'true',
  SMS_PROVIDER_URL: process.env.SMS_PROVIDER_URL || '',
  SMS_PROVIDER_API_KEY: process.env.SMS_PROVIDER_API_KEY || '',
  EMAIL_PROVIDER_URL: process.env.EMAIL_PROVIDER_URL || '',
  EMAIL_PROVIDER_API_KEY: process.env.EMAIL_PROVIDER_API_KEY || '',
  PUSH_PROVIDER_URL: process.env.PUSH_PROVIDER_URL || '',
  PUSH_PROVIDER_API_KEY: process.env.PUSH_PROVIDER_API_KEY || '',
  IVR_PROVIDER_URL: process.env.IVR_PROVIDER_URL || '',
  IVR_PROVIDER_API_KEY: process.env.IVR_PROVIDER_API_KEY || ''
};

export function assertProductionConfig(config=env) {
  if (config.NODE_ENV!=='production') return;
  const problems:string[]=[];
  if (config.AUTH_DEBUG_HINTS || config.DEMO_MODE_ENABLED) problems.push('debug hints or demo login enabled');
  if (!URL.canParse(config.CORS_ORIGIN) || !config.CORS_ORIGIN.startsWith('https://') ||
      new URL(config.CORS_ORIGIN).origin!==config.CORS_ORIGIN || config.CORS_ORIGIN.includes('*')) problems.push('CORS_ORIGIN');
  for (const key of ['JWT_ACCESS_SECRET','JWT_REFRESH_SECRET','STUDENT_PII_SECRET'] as const) {
    if (config[key].trim().length<32) problems.push(key);
  }
  if (new Set([config.JWT_ACCESS_SECRET,config.JWT_REFRESH_SECRET,config.STUDENT_PII_SECRET]).size!==3)
    problems.push('reused secrets');
  if (problems.length) throw new Error('Unsafe production configuration: '+problems.join(', '));
}
