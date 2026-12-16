import { createApp } from './app';

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name}. Copy .env.example to .env and fill it in.`);
  return value;
}

const port = Number(process.env.PORT ?? 3000);

createApp({
  jwtSecret: required('JWT_SECRET'),
  adminPassword: required('ADMIN_PASSWORD'),
  viewerPassword: required('VIEWER_PASSWORD')
}).listen(port, process.env.HOST ?? '127.0.0.1', () => console.log(`API listening on http://localhost:${port}`));
