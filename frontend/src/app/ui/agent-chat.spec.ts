import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LiveService } from '../core/live.service';
import { AgentChat } from './agent-chat';

const fix = { id: 'fault-1', label: 'Restart the server demo-edge-east' };

function setup(enabled = true, alarms: unknown[] = []) {
  const data = signal<unknown>({ alarms });
  TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), { provide: LiveService, useValue: { data } }] });
  const f = TestBed.createComponent(AgentChat);
  const http = TestBed.inject(HttpTestingController);
  const el = f.nativeElement as HTMLElement;
  f.detectChanges();
  http.expectOne('/api/agent').flush({ enabled, ai: true });
  f.detectChanges();
  const press = (text: string) => { [...el.querySelectorAll('button')].find(b => b.textContent?.includes(text))!.click(); f.detectChanges(); };
  const answer = (path: string, body: object, options = {}) => { const r = http.expectOne(path); r.flush(body, options); f.detectChanges(); return r.request.body; };
  return { el, press, answer, data, f, http };
}

describe('AgentChat', () => {
  it('is not there when the server has no chat, as on a real network', () => {
    expect(setup(false).el.querySelector('button')).toBeNull();
  });

  it('invites to ask when something breaks', () => {
    const { el, data, f } = setup();
    expect(el.textContent).toContain('Your guide to this network');
    data.set({ alarms: [{}] });
    f.detectChanges();
    expect(el.textContent).toContain('Something broke. Ask me why');
  });

  it('asks, shows the steps, and fixes only after a yes', () => {
    const { el, press, answer, http } = setup(true, [{}]);
    press('Ask Agent 5G');
    press('What is wrong?');
    expect(el.textContent).toContain('Looking at the network');
    answer('/api/agent/chat', { text: 'A server is too hot.', steps: ['Looked at all sites and alarms'], fix, ai: true });
    expect(el.querySelector('details')?.textContent).toContain('Looked at all sites and alarms');
    http.expectNone('/api/agent/fix');
    press('Yes, fix it');
    expect(answer('/api/agent/fix', { fixed: true, text: 'Fixed. I checked it twice.' })).toEqual({ id: 'fault-1' });
    expect(el.textContent).toContain('Fixed. I checked it twice.');
    expect(el.textContent).not.toContain('Yes, fix it');
  });

  it('"Not now" takes the button away and changes nothing', () => {
    const { el, press, answer, http } = setup(true, [{}]);
    press('Ask Agent 5G');
    press('What is wrong?');
    answer('/api/agent/chat', { text: 'Hot.', steps: [], fix, ai: true });
    press('Not now');
    expect(el.textContent).not.toContain('Yes, fix it');
    http.expectNone('/api/agent/fix');
  });

  it('sends a typed question with the conversation, and empties the box', () => {
    const { el, press, answer } = setup();
    press('Ask Agent 5G');
    const input = el.querySelector('input')!;
    const send = (text: string) => { input.value = text; press('Send'); };
    send('Is it OK?');
    expect(input.value).toBe('');
    answer('/api/agent/chat', { text: 'Yes.', steps: [], fix: null, ai: false });
    expect(el.textContent).not.toContain('What I did');
    send('Why?');
    expect(answer('/api/agent/chat', { text: 'All sites are up.', steps: [], fix: null, ai: true })).toEqual({ question: 'Why?', history: [{ who: 'you', text: 'Is it OK?' }, { who: 'agent', text: 'Yes.' }] });
  });

  it('breaks something on request, and says plainly when that is not possible', () => {
    const { el, press, answer } = setup();
    press('Ask Agent 5G');
    press('Break something for me');
    answer('/api/agent/break', { message: 'Something is already broken. Ask me what is wrong.' }, { status: 409, statusText: 'Conflict' });
    expect(el.querySelector('.error')?.textContent).toContain('already broken');
  });

  it('says what it is for, and that the full Agent 5G is another program', () => {
    const { el, press } = setup();
    press('Ask Agent 5G');
    expect(el.textContent).toContain('I answer questions about this network only');
    expect(el.querySelector('.two')?.textContent).toContain('different job');
  });

  it('leads the visitor to a page', () => {
    const { el, press, answer } = setup();
    press('Ask Agent 5G');
    press('Where do I see old alarms?');
    answer('/api/agent/chat', { text: 'On the Alarms page.', steps: [], fix: null, page: { path: '/alarms', label: 'Open Alarms' }, ai: true });
    expect(el.querySelector('a.go')?.getAttribute('href')).toBe('/alarms');
  });

  it('closes with Escape', () => {
    const { el, press, f } = setup();
    press('Ask Agent 5G');
    el.querySelector('[role=dialog]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    f.detectChanges();
    expect(el.querySelector('[role=dialog]')).toBeNull();
  });
});
