import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { readFileSync } from 'node:fs';

const envFile = process.env.NODE_ENV === 'production' ? '../../.env.production' : '../.env';
dotenv.config({ path: fileURLToPath(new URL(envFile, import.meta.url)) });

const base = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  MONGODB_URI: z.string().min(1),
  JWT_SECRET: z.string().min(32),
  CLIENT_ORIGIN: z.string().url().default('http://localhost:5173'),
  PUBLIC_URL: z.string().url().default('http://localhost:5173'),
  JUDGE0_URL: z.preprocess(value => value || undefined, z.string().url().optional()),
  JUDGE0_PYTHON_ID: z.preprocess(value => value || undefined, z.coerce.number().int().positive().optional()),
  JUDGE0_AUTH_TOKEN: z.string().optional(),
  PAYMENT_MODE: z.enum(['demo', 'stripe', 'disabled']).optional(),
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  SMTP_URL: z.preprocess(value => value || undefined, z.string().url().optional()),
  MAIL_FROM: z.preprocess(value => value || undefined, z.string().email().optional()),
  SUPPORT_EMAIL: z.preprocess(value => value || undefined, z.string().email().optional()),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
});

export function loadConfig(env = process.env) {
  const values = { ...env };
  const hostname = values.SKILLPATH_DOMAIN || values.RENDER_EXTERNAL_HOSTNAME;
  if (values.NODE_ENV === 'production' && hostname) {
    const domain = z.hostname().safeParse(hostname);
    if (!domain.success) throw new Error('Set SKILLPATH_DOMAIN to the public hostname, such as learn.example.com.');
    values.CLIENT_ORIGIN ||= 'https://' + domain.data;
    values.PUBLIC_URL ||= 'https://' + domain.data;
  }
  for (const name of ['MONGODB_URI', 'JWT_SECRET', 'JUDGE0_AUTH_TOKEN', 'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'SMTP_URL']) {
    if (env[name + '_FILE']) values[name] = readFileSync(env[name + '_FILE'], 'utf8').trim();
  }
  const result = base.safeParse(values);
  if (!result.success) {
    throw new Error('Check these server configuration keys: ' + result.error.issues.map(issue => issue.path.join('.')).join(', '));
  }
  const config = result.data;
  config.PAYMENT_MODE ??= config.NODE_ENV === 'test' ? 'demo' : 'disabled';
  if (config.NODE_ENV !== 'test' && config.PAYMENT_MODE === 'demo') {
    throw new Error('Choose stripe or disabled for PAYMENT_MODE.');
  }
  if (!!config.JUDGE0_URL !== !!config.JUDGE0_PYTHON_ID) {
    throw new Error('Configure both JUDGE0_URL and JUDGE0_PYTHON_ID for live execution.');
  }
  if (config.NODE_ENV === 'production' && config.JUDGE0_URL && !config.JUDGE0_URL.startsWith('https://')) {
    throw new Error('The production Judge0 connection must use HTTPS.');
  }
  const publicUrl = new URL(config.PUBLIC_URL);
  const clientUrl = new URL(config.CLIENT_ORIGIN);
  if (config.NODE_ENV === 'production') {
    if (publicUrl.protocol !== 'https:' || clientUrl.origin !== publicUrl.origin || publicUrl.href !== publicUrl.origin + '/') {
      throw new Error('Set SKILLPATH_DOMAIN to your public hostname or provide matching HTTPS URLs in PUBLIC_URL and CLIENT_ORIGIN.');
    }
  }
  if (config.PAYMENT_MODE === 'stripe' && (!/^(sk|rk)_(live|test)_/.test(config.STRIPE_SECRET_KEY ?? '') || !config.STRIPE_WEBHOOK_SECRET?.startsWith('whsec_'))) {
    throw new Error('Stripe mode requires STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET.');
  }
  if (!!config.SMTP_URL !== !!config.MAIL_FROM || (config.SMTP_URL && !/^smtps?:\/\//i.test(config.SMTP_URL))) {
    throw new Error('Configure SMTP_URL and MAIL_FROM together for password recovery.');
  }
  config.CLIENT_ORIGIN = clientUrl.origin;
  config.PUBLIC_URL = publicUrl.origin;
  return config;
}

