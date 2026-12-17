// Creates backend/.env with a random token secret and the admin password you type.
import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';

const file = new URL('../.env', import.meta.url);
if (existsSync(file)) {
  console.log('.env already exists. Delete it first to set up again.');
  process.exit(0);
}

const input = createInterface({ input: process.stdin, output: process.stdout });
let password = '';
while (password.length < 12 || /[\s#'"`]/.test(password)) {
  password = await input.question('Choose an admin password (12+ characters, no spaces, quotes or #): ');
}
input.close();

writeFileSync(file, [
  `JWT_SECRET=${randomBytes(32).toString('hex')}`,
  'ADMIN_USERNAME=admin',
  `ADMIN_PASSWORD=${password}`,
  'MONGO_URL=mongodb://127.0.0.1:27017/netpulse',
  'DATA_SOURCE=demo',
  'AUTO_FAULTS=true',
  'PORT=3000',
  ''
].join('\n'), { mode: 0o600 });
console.log('Saved .env. Sign in as "admin" with that password.');
