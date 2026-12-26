import { Component, ElementRef, OnInit, computed, effect, inject, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AgentService } from '../core/agent.service';
import { LiveService } from '../core/live.service';
import { Mood, Robot } from './robot';

const DOING = { looking: 'Looking at the network', fixing: 'Fixing it, then checking twice', breaking: 'Breaking something', '': '' };

/** Agent 5G on the demo network: a robot button on every page that opens a chat beside it. */
@Component({
  selector: 'app-agent-chat',
  imports: [Robot, RouterLink],
  styleUrl: './agent-chat.css',
  template: `
    @if (agent.enabled()) {
      @if (!open()) {
        <button type="button" class="open" [class.alert]="alarms().length" (click)="show()" aria-haspopup="dialog" #opener>
          <app-robot [mood]="mood()" />
          <span><strong>Ask Agent 5G</strong><small>{{ alarms().length ? 'Something broke. Ask me why' : 'Your guide to this network' }}</small></span>
        </button>
      } @else {
        <section class="panel" role="dialog" aria-labelledby="agent-title" (keydown.escape)="hide()">
          <header class="head">
            <app-robot [mood]="mood()" />
            <div><h2 id="agent-title">Agent 5G <span>Network guide</span></h2><p>{{ line() }}</p></div>
            <button type="button" class="btn btn-quiet close" (click)="hide()" aria-label="Close the chat">
              <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" /></svg>
            </button>
          </header>

          <div class="talk" role="log" aria-label="Conversation" tabindex="0" #talk>
            <div class="msg agent"><p>Hi! I am your guide to this 5G network. I answer questions about this network only.</p>
              <ul><li>Ask how the sites are doing</li><li>Ask what is wrong, and I find the cause and offer a fix</li><li>Ask where to find something in NetPulse</li></ul>
              <p>I change nothing without your yes.</p></div>
            <aside class="two"><strong>There is also a full Agent 5G</strong><p>It does a different job: it watches real apps in Docker, reads their logs, and restarts what is broken after a yes. <a href="https://github.com/SaiGaneshhtml/agent-5g" target="_blank" rel="noopener">See the project and its demo video</a></p></aside>
            @for (m of agent.messages(); track $index; let last = $last) {
              <div class="msg" [class]="m.who" [class.error]="m.error">
                <span class="sr-only">{{ m.who === 'you' ? 'You: ' : 'Agent 5G: ' }}</span>
                <p>{{ m.text }}</p>
                @if (m.steps?.length) {
                  <details><summary>What I did</summary><ol>@for (s of m.steps; track s) { <li>{{ s }}</li> }<li>{{ m.ai ? 'Answered with Gemini, numbers checked by code' : 'Answered with simple rules, without AI' }}</li></ol></details>
                }
                @if (m.page; as page) { <a class="btn btn-secondary go" [routerLink]="page.path">{{ page.label }}</a> }
                @if (last && m.fix; as fix) {
                  <div class="yes"><strong>{{ fix.label }}?</strong>
                    <button type="button" class="btn btn-primary" (click)="agent.fix(fix)">Yes, fix it</button><button type="button" class="btn btn-secondary" (click)="agent.dropFixes()">Not now</button></div>
                }
              </div>
            }
            @if (agent.doing()) { <div class="msg agent"><p>{{ line() }}</p></div> }
            @else if (!waiting()) {
              <div class="ideas" role="group" aria-label="Ideas">
                @for (idea of ideas(); track idea) { <button type="button" (click)="agent.ask(idea)">{{ idea }}</button> }
                @if (!alarms().length) { <button type="button" class="break" (click)="agent.break()">Break something for me</button> }
              </div>
            }
          </div>

          <footer class="ask">
            <form (submit)="send($event)">
              <label class="sr-only" for="agent-question">Your question</label>
              <input id="agent-question" class="input" maxlength="300" autocomplete="off" placeholder="Ask about this network" #question />
              <button type="submit" class="btn btn-primary" [disabled]="agent.doing()">Send</button>
            </form>
            <p class="note">Demo network.{{ agent.ai() ? ' Questions go to Google Gemini, so write nothing private.' : '' }}</p>
          </footer>
        </section>
      }
    }
  `
})
export class AgentChat implements OnInit {
  protected readonly agent = inject(AgentService);
  private readonly live = inject(LiveService);
  protected readonly open = this.agent.open;
  private readonly question = viewChild<ElementRef<HTMLInputElement>>('question');
  private readonly opener = viewChild<ElementRef<HTMLButtonElement>>('opener');
  private readonly talk = viewChild<ElementRef<HTMLElement>>('talk');

  protected readonly alarms = computed(() => this.live.data()?.alarms ?? []);
  protected readonly waiting = computed(() => Boolean(this.agent.messages().at(-1)?.fix));
  protected readonly mood = computed<Mood>(() => {
    const doing = this.agent.doing();
    if (doing === 'fixing') return 'fixing';
    if (doing) return 'looking';
    if (this.waiting()) return 'waiting';
    if (this.alarms().length) return 'help';
    return this.agent.messages().at(-1)?.text.startsWith('Fixed.') ? 'happy' : 'watching';
  });
  protected readonly line = computed(() => {
    const count = this.alarms().length;
    return DOING[this.agent.doing()] || (this.waiting() ? 'I need your yes' : count ? `${count} ${count === 1 ? 'problem' : 'problems'} right now` : 'All sites are healthy');
  });
  protected readonly ideas = computed(() => (this.alarms().length ? ['What is wrong?', 'What does it change for users?'] : ['Is the network OK?', 'Which site is busiest?', 'Where do I see old alarms?', 'How were you built?']));

  constructor() {
    // Keep the newest message in view.
    effect(() => {
      this.agent.messages(); this.agent.doing();
      const talk = this.talk()?.nativeElement;
      if (talk) setTimeout(() => talk.scrollTo?.({ top: talk.scrollHeight }));
    });
  }

  ngOnInit(): void { this.agent.load(); }

  protected show(): void { this.open.set(true); setTimeout(() => this.question()?.nativeElement.focus()); }
  protected hide(): void { this.open.set(false); setTimeout(() => this.opener()?.nativeElement.focus()); }

  protected send(event: Event): void {
    event.preventDefault();
    const input = this.question()!.nativeElement;
    if (this.agent.doing() || !input.value.trim()) return;
    this.agent.ask(input.value);
    input.value = '';
  }
}
