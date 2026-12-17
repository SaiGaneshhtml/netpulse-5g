export interface Config {
  jwtSecret: string;
  adminUsername: string;
  adminPassword: string;
  mongoUrl: string;
  dataSource: 'demo' | 'prometheus';
  autoFaults: boolean;
  port: number;
  host: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const required = (name: string, minLength: number) => {
    const value = env[name] ?? '';
    if (value.length < minLength) throw new Error(`${name} must be at least ${minLength} characters. Run "npm run setup".`);
    return value;
  };
  const dataSource = env.DATA_SOURCE ?? 'demo';
  if (dataSource !== 'demo' && dataSource !== 'prometheus') throw new Error('DATA_SOURCE must be "demo" or "prometheus".');

  return {
    jwtSecret: required('JWT_SECRET', 32),
    adminUsername: (env.ADMIN_USERNAME ?? 'admin').toLowerCase(),
    adminPassword: required('ADMIN_PASSWORD', 12),
    mongoUrl: env.MONGO_URL ?? 'mongodb://127.0.0.1:27017/netpulse',
    dataSource,
    autoFaults: env.AUTO_FAULTS !== 'false',
    port: Number(env.PORT ?? 3000),
    host: env.HOST ?? '127.0.0.1'
  };
}
