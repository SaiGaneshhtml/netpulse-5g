// Run after "ng build" on Netlify. Writes dist/frontend/browser/config.js with the backend address from API_URL.
import { writeFileSync } from 'node:fs';

const raw = (process.env.API_URL ?? '').trim();
let apiUrl = '';
if (raw) {
  let url;
  try { url = new URL(raw); } catch { url = null; }
  if (!url || !['http:', 'https:'].includes(url.protocol)) {
    console.error(`API_URL must be a full address such as https://netpulse-api.onrender.com (got "${raw}").`);
    process.exit(1);
  }
  apiUrl = url.origin;
} else if (process.env.NETLIFY) {
  console.error('API_URL is not set. In Netlify, add it under Site configuration > Environment variables.');
  process.exit(1);
}

writeFileSync(new URL('../dist/frontend/browser/config.js', import.meta.url), `window.__NETPULSE__ = { apiUrl: ${JSON.stringify(apiUrl)}, liveSite: ${JSON.stringify((process.env.LIVE_SITE_NAME ?? '').trim())} };\n`);
console.log(`config.js written. API address: ${apiUrl || '(same website)'}`);
