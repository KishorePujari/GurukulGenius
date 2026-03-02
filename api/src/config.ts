import dotenv from 'dotenv';

dotenv.config();

export const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: Number(process.env.PORT || 8080),
  DATABASE_URL: process.env.DATABASE_URL || '',
  JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET || 'replace-me',
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || 'replace-me-refresh',
  STUDENT_PII_SECRET: process.env.STUDENT_PII_SECRET || '',
  ACCESS_TOKEN_TTL: process.env.ACCESS_TOKEN_TTL || '15m',
  REFRESH_TOKEN_TTL_DAYS: Number(process.env.REFRESH_TOKEN_TTL_DAYS || 30),
  OTP_TTL_MINUTES: Number(process.env.OTP_TTL_MINUTES || 5),
  CORS_ORIGIN: process.env.CORS_ORIGIN || '*'
};
