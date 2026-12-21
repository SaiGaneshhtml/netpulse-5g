export interface Config {
  production: boolean;
  jwtSecret: string;
  adminUsername: string;
  adminPassword: string;
  mongoUrl: string;
  dataSource: 'demo' | 'prometheus';
  autoFaults: boolean;
  port: number;
  host: string;
  /** Web addresses allowed to call the API from a browser. Empty means same-origin only. */
  frontendUrls: string[];
  /** How many proxies sit in front of the API (Render needs 1), so rate limits see the real visitor. */
  trustProxy: number;
}

/** Turns "https://app.example.com/" into "https://app.example.com", the form browsers send as Origin. */
function toOrigin(value: string): string {
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('bad protocol');
    return url.origin;
  } catch {
    throw new Error(`FRONTEND_URL has an invalid address: "${value}". Use a full address such as https://your-app.netlify.app`);
  }
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const required = (name: string, minLength: number) => {
    const value = env[name] ?? '';
    if (value.length < minLength) throw new Error(`${name} must be at least ${minLength} characters. See .env.example.`);
    return value;
  };
  const dataSource = env.DATA_SOURCE ?? 'demo';
  if (dataSource !== 'demo' && dataSource !== 'prometheus') throw new Error('DATA_SOURCE must be "demo" or "prometheus".');

  const production = env.NODE_ENV === 'production';
  const frontendUrls = (env.FRONTEND_URL ?? '').split(',').map(s => s.trim()).filter(Boolean).map(toOrigin);
  if (production && !frontendUrls.length) throw new Error('FRONTEND_URL is required in production. Set it to the address of your website.');

  const trustProxy = Number(env.TRUST_PROXY ?? 0);
  if (!Number.isInteger(trustProxy) || trustProxy < 0) throw new Error('TRUST_PROXY must be a whole number such as 0 or 1.');

  return {
    production,
    jwtSecret: required('JWT_SECRET', 32),
    adminUsername: (env.ADMIN_USERNAME ?? 'admin').toLowerCase(),
    adminPassword: required('ADMIN_PASSWORD', 12),
    mongoUrl: env.MONGO_URL ?? 'mongodb://127.0.0.1:27017/netpulse',
    dataSource,
    autoFaults: env.AUTO_FAULTS !== 'false',
    port: Number(env.PORT ?? 3000),
    host: env.HOST ?? '127.0.0.1',
    frontendUrls,
    trustProxy
  };
}
