import { AgentOptions } from './system';

export interface Config {
  production: boolean;
  jwtSecret: string;
  adminUsername: string;
  adminPassword: string;
  mongoUrl: string;
  dataSource: 'demo' | 'prometheus';
  /** Set when dataSource is 'prometheus'. */
  prometheus: { url: string; siteName: string; latitude: number; longitude: number } | null;
  autoFaults: boolean;
  port: number;
  host: string;
  /** Web addresses allowed to call the API from a browser. Empty means same-origin only. */
  frontendUrls: string[];
  /** How many proxies sit in front of the API (Render needs 1), so rate limits see the real visitor. */
  trustProxy: number;
  /** Set when AGENT_URL is set: Agent 5G watches this NetPulse. */
  agent: AgentOptions | null;
  /** Set when GEMINI_API_KEY is set: the chat uses AI. */
  gemini: { apiKey: string; models: string[]; perDay: number } | null;
}

const EXAMPLES: Record<string, string> = {
  FRONTEND_URL: 'https://your-app.netlify.app',
  PROMETHEUS_URL: 'http://127.0.0.1:9091',
  AGENT_URL: 'http://127.0.0.1:8500',
  AGENT_LINK: 'http://localhost:8500'
};

/** Turns "https://app.example.com/" into "https://app.example.com", the form browsers send as Origin. */
function toOrigin(value: string, name = 'FRONTEND_URL'): string {
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('bad protocol');
    return url.origin;
  } catch {
    throw new Error(`${name} has an invalid address: "${value}". Use a full address such as ${EXAMPLES[name]}`);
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

  const coordinate = (name: string, fallback: number, max: number) => {
    const value = Number(env[name] || fallback);
    if (!Number.isFinite(value) || Math.abs(value) > max) throw new Error(`${name} must be a number between -${max} and ${max}.`);
    return value;
  };
  const prometheus = dataSource === 'prometheus'
    ? { url: toOrigin(env.PROMETHEUS_URL ?? '', 'PROMETHEUS_URL'), siteName: env.SITE_NAME || 'Open5GS lab', latitude: coordinate('SITE_LATITUDE', 17.385, 90), longitude: coordinate('SITE_LONGITUDE', 78.4867, 180) }
    : null;

  const production = env.NODE_ENV === 'production';
  const frontendUrls = (env.FRONTEND_URL ?? '').split(',').map(s => s.trim()).filter(Boolean).map(s => toOrigin(s));
  if (production && !frontendUrls.length) throw new Error('FRONTEND_URL is required in production. Set it to the address of your website.');

  const trustProxy = Number(env.TRUST_PROXY ?? 0);
  if (!Number.isInteger(trustProxy) || trustProxy < 0) throw new Error('TRUST_PROXY must be a whole number such as 0 or 1.');

  const agent = env.AGENT_URL
    ? { url: toOrigin(env.AGENT_URL, 'AGENT_URL'), link: toOrigin(env.AGENT_LINK || 'http://localhost:8500', 'AGENT_LINK'), app: 'NetPulse 5G' }
    : null;

  const perDay = Number(env.AGENT_AI_PER_DAY || 200);
  if (!Number.isInteger(perDay) || perDay < 0) throw new Error('AGENT_AI_PER_DAY must be a whole number such as 200.');
  const gemini = env.GEMINI_API_KEY ? { apiKey: env.GEMINI_API_KEY.trim(), models: (env.GEMINI_MODELS || 'gemini-3.5-flash-lite,gemini-3.8-flash').split(',').map(m => m.trim()).filter(Boolean), perDay } : null;

  return {
    production,
    jwtSecret: required('JWT_SECRET', 32),
    adminUsername: (env.ADMIN_USERNAME ?? 'admin').toLowerCase(),
    adminPassword: required('ADMIN_PASSWORD', 12),
    mongoUrl: env.MONGO_URL ?? 'mongodb://127.0.0.1:27017/netpulse',
    dataSource,
    prometheus,
    autoFaults: env.AUTO_FAULTS !== 'false',
    port: Number(env.PORT ?? 3000),
    host: env.HOST ?? '127.0.0.1',
    frontendUrls,
    trustProxy,
    agent,
    gemini
  };
}
