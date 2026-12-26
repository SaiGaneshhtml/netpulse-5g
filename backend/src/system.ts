import { Router } from 'express';
import { requireAuth } from './auth';

export interface AgentOptions {
  /** Where this API reaches Agent 5G, for example http://host.docker.internal:8500 */
  url: string;
  /** Where the admin's browser opens Agent 5G. */
  link: string;
  /** The name of NetPulse in Agent 5G's settings file. */
  app: string;
}

export type PartState = 'healthy' | 'warning' | 'critical';

export interface SystemHealth {
  /** False when Agent 5G is not set up, so the website hides the panel. */
  enabled: boolean;
  /** Why there is nothing to show, in plain words. */
  problem: string | null;
  checkedAt: string | null;
  parts: { name: string; state: PartState; detail: string }[];
  link: string | null;
}

interface AgentService { label: string; state: string; reason: string; because: string[] }
interface AgentApp { name: string; docker: boolean; checked: string | null; services: AgentService[] }

const TIMEOUT_MS = 3000;

function part({ label, state, reason, because }: AgentService): SystemHealth['parts'][number] {
  if (state === 'ok') return { name: label, state: 'healthy', detail: 'Working' };
  if (state === 'affected') return { name: label, state: 'warning', detail: `Waiting for: ${because.join(', ')}` };
  if (state === 'broken' || state === 'down') return { name: label, state: 'critical', detail: reason };
  return { name: label, state: 'warning', detail: state === 'starting' ? 'Starting' : 'Checking again' };
}

/** Asks Agent 5G how NetPulse's own containers are. It only reads: fixing needs a sign-in on Agent 5G itself. */
export async function systemHealth(agent: AgentOptions | null | undefined): Promise<SystemHealth> {
  const empty = { checkedAt: null, parts: [], link: agent?.link ?? null };
  if (!agent) return { enabled: false, problem: null, ...empty };
  try {
    const response = await fetch(`${agent.url}/api/status`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) throw new Error(`Agent 5G answered ${response.status}`);
    const { apps } = (await response.json()) as { apps: AgentApp[] };
    const app = apps.find(a => a.name === agent.app);
    if (!app) return { enabled: true, problem: `Agent 5G is running, but it does not watch "${agent.app}" yet.`, ...empty };
    if (!app.docker) return { enabled: true, problem: 'Agent 5G cannot reach Docker.', ...empty };
    if (!app.services.length) return { enabled: true, problem: 'Agent 5G is doing its first check.', ...empty };
    return { enabled: true, problem: null, checkedAt: app.checked, parts: app.services.map(part), link: agent.link };
  } catch {
    return { enabled: true, problem: 'Agent 5G is not answering. Is it running?', ...empty };
  }
}

export function systemRoutes(agent: AgentOptions | null | undefined, secret: string): Router {
  const router = Router();
  router.get('/system', requireAuth(secret, 'admin'), async (_req, res) => {
    res.json(await systemHealth(agent));
  });
  return router;
}
