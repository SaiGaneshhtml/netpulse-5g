import { KPIS } from '../sim/catalog';
import { Answer } from './gemini';
import { NOTES, searchNotes } from './guide';
import { NetworkTools } from './network';

const NOTE_FOR: Record<string, string> = { 'Server temperature too high': 'Server overheats', 'Radio unit unreachable': 'Radio is down', 'High PRB utilisation': 'High load' };

/** Answers with simple rules when there is no AI key, or Gemini is busy. It says less, but it is never invented. */
export function basicAnswer(tools: NetworkTools, question: string): Answer {
  const asked = question.toLowerCase();
  const reply = (text: string, step: string, fix: Answer['fix'] = null): Answer => ({ text, steps: [step], fix, ai: false });

  if (!/wrong|broke|problem|fix|alarm|status|healthy|\bok\b|okay|down|why/.test(asked)) {
    const kpi = KPIS.find(k => asked.includes(k.name.toLowerCase()) || asked.includes(k.id.replace(/_/g, ' ')));
    if (kpi) {
      const { step, data } = tools.run('look_at_kpi', { kpi: kpi.id });
      const { sites } = data as { sites: { site: string; now: number | null }[] };
      return reply(`${kpi.explanation} Right now: ${sites.map(s => `${s.site} ${s.now ?? 'not measured'}`).join(', ')} (${kpi.unit}).`, step);
    }
    const [note] = searchNotes(question, 1);
    if (note) return reply(note.text, `Read the guide: ${note.title}`);
  }
  const [alarm] = tools.alarms();
  if (!alarm) return reply('Everything is healthy: all sites are up and there are no active alarms. You can break something on purpose with the button below and watch me find it.', 'Looked at all sites and alarms');
  const fault = tools.fault(alarm.target);
  const why = NOTES.find(n => n.title === NOTE_FOR[alarm.problem])?.text.split('. ').slice(0, 2).join('. ') ?? '';
  return reply(`${alarm.problem}: ${alarm.target}${alarm.target === alarm.site ? '' : ` at ${alarm.site}`}. ${why}.`, 'Looked at all sites and alarms', fault ? tools.fixFor(fault) : null);
}
