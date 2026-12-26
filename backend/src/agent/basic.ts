import { KPIS } from '../sim/catalog';
import { Answer, offTopic } from './gemini';
import { NOTES, searchNotes } from './guide';
import { NetworkTools } from './network';

const NOTE_FOR: Record<string, string> = { 'Server temperature too high': 'Server overheats', 'Radio unit unreachable': 'Radio is down', 'High PRB utilisation': 'High load' };

/** Answers with simple rules when there is no AI key, or Gemini is busy. It says less, but it is never invented. */
export function basicAnswer(tools: NetworkTools, question: string): Answer {
  const asked = question.toLowerCase();
  const reply = (text: string, step: string, fix: Answer['fix'] = null): Answer => ({ text, steps: [step], fix, page: null, ai: false });

  if (/\b(python|java|javascript|html|css|sql|script|program|code|poem|joke|story|essay|song|recipe)\b/.test(asked) && /\b(write|give|gimme|show|create|generate|make|tell|hello world)\b/.test(asked)) return offTopic(false);
  if (/^(hi|hello|hey)\b|what can you do|who are you|what are you|\bhelp\b|what is this/.test(asked)) return reply('I am Agent 5G, the guide to this 5G network. I can tell you how the sites are doing, find out what is wrong, offer a fix, and show you where things are.', 'Read the guide: How this agent works');

  if (/\bwho\b.*\b(made|built|build|created|developed|wrote|owns)\b|\b(developer|author|creator)\b/.test(asked)) return reply(NOTES.find(n => n.title === 'Who made it')!.text, 'Read the guide: Who made it');
  if (/\bwhere\b|\bpages?\b/.test(asked)) {
    const wanted = [/alarm|problem|past/, /kpi|chart|measure|latency|throughput/, /server|radio|equipment|inventory|hardware/, /learn|explain|guide/].findIndex(words => words.test(asked));
    return { ...reply(NOTES.find(n => n.title === 'Finding your way')!.text, 'Read the guide: Finding your way'), page: tools.run('show_page', { page: ['alarms', 'kpis', 'inventory', 'guide'][wanted] ?? 'overview' }).page };
  }
  if (!/wrong|broke|problem|fix|alarm|status|healthy|\bok\b|okay|down|slow|busiest|network|\bsites?\b|\bdemo (north|east|central|south|west)\b/.test(asked)) {
    const kpi = KPIS.find(k => asked.includes(k.name.toLowerCase()) || asked.includes(k.id.replace(/_/g, ' ')));
    if (kpi) {
      const { step, data } = tools.run('look_at_kpi', { kpi: kpi.id });
      const { sites } = data as { sites: { site: string; now: number | null }[] };
      return reply(`${kpi.explanation} Right now: ${sites.map(s => `${s.site} ${s.now ?? 'not measured'}`).join(', ')} (${kpi.unit}).`, step);
    }
    const [note] = searchNotes(question, 1);
    if (note) return reply(note.text, `Read the guide: ${note.title}`);
    return offTopic(false);
  }
  const [alarm] = tools.alarms();
  if (!alarm) return reply('Everything is healthy: all sites are up and there are no active alarms. You can break something on purpose with the button below and watch me find it.', 'Looked at all sites and alarms');
  const fault = tools.fault(alarm.target);
  const why = NOTES.find(n => n.title === NOTE_FOR[alarm.problem])?.text.split('. ').slice(0, 2).join('. ') ?? '';
  return reply(`${alarm.problem}: ${alarm.target}${alarm.target === alarm.site ? '' : ` at ${alarm.site}`}. ${why}.`, 'Looked at all sites and alarms', fault ? tools.fixFor(fault) : null);
}
