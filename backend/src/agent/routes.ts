import { Router } from 'express';
import { limit, requireAuth } from '../auth';
import { KPIS } from '../sim/catalog';
import { FaultType, NetworkSource } from '../sim/types';
import { basicAnswer } from './basic';
import { AskModel, Turn, askGemini } from './gemini';
import { KEY_KPI, NetworkTools, kpiState } from './network';

export interface ChatOptions {
  ask: AskModel;
  /** After this many AI answers in a day, simple rules answer. It protects the free limit. */
  perDay: number;
}

const MAX_QUESTION = 300;
const MAX_HISTORY = 6;
/** Faults started from the chat end by themselves, so no visitor can leave the demo broken for the next one. */
const VISITOR_FAULT_MS = 4 * 60_000;
const TYPES: FaultType[] = ['server_overheat', 'radio_down', 'high_load'];

function readHistory(value: unknown): Turn[] {
  if (!Array.isArray(value)) return [];
  const turns = value.filter(t => t && (t.who === 'you' || t.who === 'agent') && typeof t.text === 'string' && t.text)
    .map(t => ({ who: t.who, text: t.text.slice(0, 800) }) as Turn).slice(-MAX_HISTORY);
  return turns.slice(Math.max(0, turns.findIndex(t => t.who === 'you'))); // Gemini wants the person to speak first
}

/** Resolves at the next measurement of the simulator, or after 8 seconds. */
function nextMeasurement(source: NetworkSource): Promise<void> {
  const from = source.latest().time;
  return new Promise(done => {
    const finish = () => { stop(); clearTimeout(timer); done(); };
    const stop = source.onUpdate(() => { if (source.latest().time > from) finish(); });
    const timer = setTimeout(finish, 8000);
  });
}

/** The chat. It exists only on demo data: a real network's data must not go to an AI service, and nobody may "fix" it from a chat. */
export function agentRoutes(source: NetworkSource, secret: string, chat: ChatOptions | null | undefined): Router {
  const router = Router();
  const tools = new NetworkTools(source);
  const anyone = requireAuth(secret);
  let day = '', used = 0;

  router.get('/agent', anyone, (_req, res) => res.json({ enabled: source.controls, ai: Boolean(chat) }));
  if (!source.controls) return router;

  router.post('/agent/chat', anyone, limit(12), async (req, res) => {
    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    if (!question || question.length > MAX_QUESTION) {
      res.status(400).json({ message: `Write a question with up to ${MAX_QUESTION} characters.` });
      return;
    }
    const today = new Date().toISOString().slice(0, 10);
    if (day !== today) { day = today; used = 0; }
    if (chat && used < chat.perDay) {
      used++;
      try {
        res.json(await askGemini(chat.ask, tools, readHistory(req.body.history), question));
        return;
      } catch (error) {
        console.warn(`The AI did not answer: ${(error as Error).message}`);
      }
    }
    res.json(basicAnswer(tools, question));
  });

  router.post('/agent/fix', anyone, limit(12), async (req, res) => {
    const fault = source.faults().find(f => f.id === req.body?.id);
    if (!fault) {
      res.status(409).json({ message: 'That problem is already over. It ended by itself, or somebody else fixed it.' });
      return;
    }
    const site = tools.siteOf(fault), kpi = KPIS.find(k => k.id === KEY_KPI[fault.type])!;
    const target = tools.nameOf(fault.target), before = tools.value(site, kpi.id);
    source.clear(fault.id);
    // Look twice, the second time at a new measurement: one good look can be luck.
    const good = () => !source.faults().some(f => f.type === fault.type && f.target === fault.target) && kpiState(kpi, tools.value(site, kpi.id)) === 'ok';
    const first = good();
    await nextMeasurement(source);
    const fixed = first && good();
    const change = `${kpi.name} at ${tools.nameOf(site)} went from ${before} to ${tools.value(site, kpi.id)} ${kpi.unit}`;
    res.json({ fixed, text: fixed ? `Fixed. I checked ${target} twice. ${change}.` : `I did it, but ${tools.nameOf(site)} is not healthy yet. ${change}. Ask me again to see what else is wrong.` });
  });

  router.post('/agent/break', anyone, limit(4), (_req, res) => {
    if (source.faults().length) {
      res.status(409).json({ message: 'Something is already broken. Ask me what is wrong.' });
      return;
    }
    const type = TYPES[Math.floor(Math.random() * TYPES.length)];
    const { servers, radios } = source.hardware();
    const targets = type === 'server_overheat' ? servers : type === 'radio_down' ? radios : source.sites();
    source.trigger(type, targets[Math.floor(Math.random() * targets.length)].id, { source: 'visitor', endsAfter: VISITOR_FAULT_MS });
    res.status(201).json({ ok: true });
  });

  return router;
}
