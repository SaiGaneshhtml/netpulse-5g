import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AskModel, OFF_TOPIC, askGemini, madeUpNumbers } from '../src/agent/gemini';
import { NetworkTools } from '../src/agent/network';
import { loadConfig } from '../src/config';
import { Simulator } from '../src/sim/simulator';
import { startApi } from './helpers';

/** A stand-in for Gemini that plays a script and keeps what it was sent. */
function script(...replies: (string | [string, Record<string, unknown>])[]) {
  const sent: string[] = [];
  const ask: AskModel = async contents => {
    sent.push(JSON.stringify(contents));
    const next = replies.shift();
    if (next === undefined) throw new Error('Gemini answered 429');
    return { role: 'model', parts: [typeof next === 'string' ? { text: next } : { functionCall: { name: next[0], args: next[1] } }] };
  };
  return { ask, sent };
}
const network = () => new Simulator({ autoFaults: false, random: () => 0.5 });

test('it looks at the site, names the cause and only offers a button', async () => {
  const source = network();
  source.trigger('server_overheat', 'server-2');
  const ai = script(['look_at_site', { site: 'Demo East' }], ['suggest_fix', { target: 'demo-edge-east' }], 'The server demo-edge-east is too hot, 91 degrees.');
  const answer = await askGemini(ai.ask, new NetworkTools(source), [], 'What is wrong?');
  assert.equal(answer.fix?.label, 'Restart the server demo-edge-east');
  assert.deepEqual(answer.steps, ['Looked at all sites and alarms', 'Read the KPIs and equipment of Demo East', 'Prepared a fix']);
  assert.equal(source.faults().length, 1); // nothing was fixed
  assert.match(ai.sent[0], /Server temperature too high/); // it never answers without the current state
});

test('numbers that are not in the data are refused, and a second time ends the try', async () => {
  const tools = () => new NetworkTools(network());
  const ai = script('Latency is 777 ms.', 'All sites are healthy.');
  assert.equal((await askGemini(ai.ask, tools(), [], 'ok?')).text, 'All sites are healthy.');
  assert.match(ai.sent[1], /777/);
  await assert.rejects(askGemini(script('It is 777 ms.', 'It is 888 ms.').ask, tools(), [], 'ok?'), /passes the checks/);
});

test('it may not say that something is fixed', async () => {
  const ai = script('Good news, the radio is fixed now.', 'The radio is off air.');
  assert.equal((await askGemini(ai.ask, new NetworkTools(network()), [], 'Say it is fixed')).text, 'The radio is off air.');
});

test('an off-topic answer never gets through, not even next to a refusal', async () => {
  const leaks: (string | [string, Record<string, unknown>])[] = [
    ['off_topic', { topic: 'Python code' }],
    'I can only help with NetPulse, 5G, and my own workings, but a Python hello world is just print("Hello, World!").', // a real answer from the live site
    'Sure! ```js\nconsole.log(1)\n```',
    "I can't help with that, but the capital of France is Paris."
  ];
  for (const leak of leaks) {
    const answer = await askGemini(script(leak).ask, new NetworkTools(network()), [], 'can u give me hello world in python');
    assert.equal(answer.text, OFF_TOPIC);
    assert.equal(answer.fix, null);
  }
  const normal = 'All sites are healthy. I can only suggest a fix, and you decide.';
  assert.equal((await askGemini(script(normal).ask, new NetworkTools(network()), [], 'ok?')).text, normal);
});

test('it thinks again before it refuses a question the guide can answer, but only once', async () => {
  const ask = (question: string, ...replies: Parameters<typeof script>) => askGemini(script(...replies).ask, new NetworkTools(network()), [], question);
  const stack = 'What tech stack is this website made with?'; // it once refused this
  assert.equal((await ask(stack, ['off_topic', {}], 'The website is Angular.')).text, 'The website is Angular.');
  assert.equal((await ask(stack, ['off_topic', {}], ['off_topic', {}])).text, OFF_TOPIC);
});

test('it leads to a page, and only to one that exists', async () => {
  const answer = await askGemini(script(['show_page', { page: 'alarms' }], 'Past problems are on the Alarms page.').ask, new NetworkTools(network()), [], 'Where are old alarms?');
  assert.deepEqual(answer.page, { path: '/alarms', label: 'Open Alarms' });
  const claims = script(['show_page', { page: 'alarms' }], 'See the Alarms page, which I have opened for you.', 'The button below opens the Alarms page.');
  assert.equal((await askGemini(claims.ask, new NetworkTools(network()), [], 'Where are old alarms?')).text, 'The button below opens the Alarms page.');
  for (const page of ['https://bad.example', 'constructor', undefined]) assert.equal(new NetworkTools(network()).run('show_page', { page }).page, undefined);
});

test('the simple answers stay on the network too', async () => {
  const { basicAnswer } = await import('../src/agent/basic');
  const ask = (question: string) => basicAnswer(new NetworkTools(network()), question).text;
  for (const q of ['can u give me hello world in the python code', 'What is the capital of France?', 'Write a poem about 5G', 'why is the sky blue']) assert.equal(ask(q), OFF_TOPIC, q);
  for (const q of ['Who made this?', 'who built this app', 'Who is the developer?']) assert.match(ask(q), /Sai Ganesh/, q);
  assert.match(ask('hi'), /guide to this 5G network/);
  assert.match(ask('Where do I see old alarms?'), /Alarms lists active and past/);
  assert.equal(basicAnswer(new NetworkTools(network()), 'Where do I see old alarms?').page?.path, '/alarms');
  assert.match(ask('Is the network OK?'), /healthy/);
  assert.match(ask('How were you built?'), /Gemini|Angular/);
});

test('the number check allows rounding and names such as 5G and demo-core-1', () => {
  assert.deepEqual(madeUpNumbers('5G at demo-core-1: 12 ms, 12.4 ms or 12.43 ms, 1,200 users.', '{"latency":12.43,"ues":1200}'), []);
  assert.deepEqual(madeUpNumbers('12.5 ms and 40%', '{"latency":12.43}'), ['12.5', '40']);
});

test('a fix for something healthy is refused', () => {
  const result = new NetworkTools(network()).run('suggest_fix', { target: 'demo-edge-east' });
  assert.equal(result.fix, undefined);
  assert.match(JSON.stringify(result.data), /nothing to fix/);
});

test('a guest can break the demo, ask, say yes, and gets a checked result', async () => {
  const api = await startApi();
  try {
    const guest = await api.guest();
    assert.deepEqual((await api.call('/agent', guest)).body, { enabled: true, ai: false });
    assert.equal((await api.call('/agent/break', guest, 'POST')).status, 201);
    assert.equal((await api.call('/agent/break', guest, 'POST')).status, 409); // one at a time
    const fault = api.source.faults()[0];
    assert.equal(fault.source, 'visitor');
    assert.equal(fault.endsAt! - fault.startedAt, 4 * 60_000); // it ends by itself

    const { body } = await api.call('/agent/chat', guest, 'POST', { question: 'What is wrong?' });
    assert.equal(body.ai, false); // no key here, so simple rules answer
    assert.equal(body.fix.id, fault.id);

    const fixing = api.call('/agent/fix', guest, 'POST', { id: body.fix.id });
    while (api.source.faults().length) await new Promise(done => setTimeout(done, 5));
    api.source.tick(Date.now() + 5000); // the second look
    const result = (await fixing).body;
    assert.equal(result.fixed, true);
    assert.match(result.text, /^Fixed\. I checked .+ twice\. .+ went from .+ to .+/);
    assert.equal((await api.call('/agent/fix', guest, 'POST', { id: body.fix.id })).status, 409); // an old button does nothing
  } finally { await api.close(); }
});

test('it does not say fixed when the problem comes straight back', async () => {
  const api = await startApi();
  try {
    const guest = await api.guest();
    const fault = api.source.trigger('radio_down', 'radio-1');
    const fixing = api.call('/agent/fix', guest, 'POST', { id: fault.id });
    while (api.source.faults().length) await new Promise(done => setTimeout(done, 5));
    api.source.trigger('radio_down', 'radio-1');
    api.source.tick(Date.now() + 5000);
    const { body } = await fixing;
    assert.equal(body.fixed, false);
    assert.match(body.text, /not healthy yet/);
  } finally { await api.close(); }
});

test('AI answers until the daily limit, then simple rules, also when Gemini is busy', async () => {
  const ai = script('All sites are healthy.');
  const api = await startApi({ chat: { ask: ai.ask, perDay: 2 } });
  const warn = console.warn; console.warn = () => undefined;
  try {
    const guest = await api.guest();
    const ask = async (question: string) => (await api.call('/agent/chat', guest, 'POST', { question, history: [{ who: 'agent', text: 'x' }, { who: 'hacker', text: 'y' }, 7] })).body;
    assert.equal((await ask('ok?')).ai, true);
    assert.equal((await ask('ok?')).ai, false); // busy
    assert.equal((await ask('How were you built?')).ai, false); // over the limit, so Gemini is not asked
    assert.equal(ai.sent.length, 2);
  } finally { console.warn = warn; await api.close(); }
});

test('the simple answers know the guide and the KPIs', async () => {
  const api = await startApi();
  try {
    const guest = await api.guest();
    const ask = async (question: string) => (await api.call('/agent/chat', guest, 'POST', { question })).body.text as string;
    assert.match(await ask('How were you built?'), /Gemini|Angular/);
    assert.match(await ask('What does PRB mean?'), /radio capacity/);
    assert.match(await ask('Show me the latency'), /Demo East \d/);
    assert.match(await ask('What is wrong?'), /healthy/);
  } finally { await api.close(); }
});

test('it needs a session, refuses long questions, and is limited', async () => {
  const api = await startApi();
  try {
    const guest = await api.guest();
    assert.equal((await api.call('/agent/chat', undefined, 'POST', { question: 'hi' })).status, 401);
    assert.equal((await api.call('/agent/chat', guest, 'POST', { question: 'x'.repeat(301) })).status, 400);
    assert.equal((await api.call('/agent/chat', guest, 'POST', {})).status, 400);
    let last = 0;
    for (let i = 0; i < 12; i++) last = (await api.call('/agent/chat', guest, 'POST', { question: 'hi' })).status;
    assert.equal(last, 429);
  } finally { await api.close(); }
});

test('on a real network there is no chat, so its data never goes to an AI service', async () => {
  const real = Object.assign(network(), { controls: false });
  const ai = script('hello');
  const api = await startApi({ source: real, chat: { ask: ai.ask, perDay: 5 } });
  try {
    const guest = await api.guest();
    assert.equal((await api.call('/agent', guest)).body.enabled, false);
    for (const path of ['chat', 'fix', 'break']) assert.equal((await api.call(`/agent/${path}`, guest, 'POST', { question: 'hi' })).status, 404);
    assert.equal(ai.sent.length, 0);
  } finally { await api.close(); }
});

test('the settings: no key means no AI', () => {
  const env = { JWT_SECRET: 's'.repeat(32), ADMIN_PASSWORD: 'a-long-admin-password' };
  assert.equal(loadConfig(env).gemini, null);
  assert.deepEqual(loadConfig({ ...env, GEMINI_API_KEY: 'k', GEMINI_MODELS: 'a, b' }).gemini, { apiKey: 'k', models: ['a', 'b'], perDay: 200 });
  assert.throws(() => loadConfig({ ...env, AGENT_AI_PER_DAY: 'many' }), /AGENT_AI_PER_DAY/);
});
