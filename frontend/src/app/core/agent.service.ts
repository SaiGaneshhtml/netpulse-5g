import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, finalize } from 'rxjs';
import { messageOf } from './auth.service';

export interface Fix { id: string; label: string }
export interface Page { path: string; label: string }
interface Answer { text: string; steps: string[]; fix: Fix | null; page?: Page | null; ai: boolean }
export interface Message { who: 'you' | 'agent'; text: string; steps?: string[]; fix?: Fix | null; page?: Page | null; ai?: boolean; error?: boolean }
export type Doing = '' | 'looking' | 'fixing' | 'breaking';

/** The conversation with Agent 5G. It lives here so it is still there when you change the page. */
@Injectable({ providedIn: 'root' })
export class AgentService {
  private readonly http = inject(HttpClient);
  readonly enabled = signal(false);
  readonly ai = signal(false);
  readonly messages = signal<Message[]>([]);
  readonly doing = signal<Doing>('');
  /** Whether the panel is open, so the page can make room for it. */
  readonly open = signal(false);

  load(): void {
    this.http.get<{ enabled: boolean; ai: boolean }>('/api/agent').subscribe({ next: a => { this.enabled.set(a.enabled); this.ai.set(a.ai); }, error: () => this.enabled.set(false) });
  }

  clear(): void {
    this.open.set(false);
    this.messages.set([]);
  }

  ask(question: string): void {
    if (this.doing() || !question.trim()) return;
    const history = this.messages().filter(m => !m.error).slice(-6).map(({ who, text }) => ({ who, text }));
    this.dropFixes();
    this.say({ who: 'you', text: question.trim() });
    this.run('looking', this.http.post<Answer>('/api/agent/chat', { question: question.trim(), history }), a => this.say({ who: 'agent', ...a }));
  }

  /** The person's yes. */
  fix(fix: Fix): void {
    if (this.doing()) return;
    this.dropFixes();
    this.say({ who: 'you', text: `Yes. ${fix.label}.` });
    this.run('fixing', this.http.post<{ fixed: boolean; text: string }>('/api/agent/fix', { id: fix.id }), r => this.say({ who: 'agent', text: r.text }));
  }

  break(): void {
    if (this.doing()) return;
    this.dropFixes();
    this.say({ who: 'you', text: 'Break something, please.' });
    this.run('breaking', this.http.post('/api/agent/break', {}), () =>
      this.say({ who: 'agent', text: 'Done, something in the demo network is broken now. Look at the page behind me, then ask me what is wrong. It repairs itself after 4 minutes if nobody fixes it.' }));
  }

  /** An old button must not stay clickable. */
  dropFixes(): void {
    this.messages.update(list => list.map(m => (m.fix ? { ...m, fix: null } : m)));
  }

  private say(message: Message): void {
    this.messages.update(list => [...list, message].slice(-40));
  }

  private run<T>(doing: Doing, call: Observable<T>, done: (value: T) => void): void {
    this.doing.set(doing);
    call.pipe(finalize(() => this.doing.set(''))).subscribe({ next: done, error: (e: unknown) => this.say({ who: 'agent', text: messageOf(e), error: true }) });
  }
}
