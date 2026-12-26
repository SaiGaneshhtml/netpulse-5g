import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { DataService, SystemHealth } from '../core/data.service';
import { SystemHealthPanel } from './system-health';

const health = (over: Partial<SystemHealth> = {}): SystemHealth => ({
  enabled: true, problem: null, checkedAt: '2026-12-26T09:00:00Z', link: 'http://localhost:8500',
  parts: [{ name: 'Database', state: 'critical', detail: 'The container has stopped' }, { name: 'Backend', state: 'warning', detail: 'Waiting for: Database' }, { name: 'Website', state: 'healthy', detail: 'Working' }], ...over
});

describe('SystemHealthPanel', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function open(...answers: Observable<SystemHealth>[]) {
    const system = vi.fn(() => answers[Math.min(system.mock.calls.length, answers.length) - 1]);
    TestBed.configureTestingModule({ providers: [{ provide: DataService, useValue: { system } }] });
    const f = TestBed.createComponent(SystemHealthPanel);
    f.detectChanges();
    const wait = (ms: number) => { vi.advanceTimersByTime(ms); f.detectChanges(); return f.nativeElement as HTMLElement; };
    return { system, wait, close: () => f.destroy() };
  }

  it('shows each part with a word, not only a colour, and a link to Agent 5G', () => {
    const el = open(of(health())).wait(1);
    expect([...el.querySelectorAll('.parts li')].map(li => li.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'Database Critical The container has stopped', 'Backend Warning Waiting for: Database', 'Website Healthy Working'
    ].map(t => expect.stringMatching(new RegExp(t.replace(/ /g, '\\s?')))));
    expect(el.querySelector('a')?.getAttribute('href')).toBe('http://localhost:8500');
  });

  it('is hidden and stops asking when Agent 5G is not set up', () => {
    const { system, wait } = open(of(health({ enabled: false, parts: [] })));
    expect(wait(1).textContent?.trim()).toBe('');
    wait(60_000);
    expect(system).toHaveBeenCalledTimes(1);
  });

  it('refreshes by itself, and stops when the page closes', () => {
    const { system, wait, close } = open(of(health()), of(health({ parts: [{ name: 'Database', state: 'healthy', detail: 'Working' }] })));
    expect(wait(1).textContent).toContain('Critical');
    expect(wait(10_000).textContent).not.toContain('Critical');
    close();
    vi.advanceTimersByTime(60_000);
    expect(system).toHaveBeenCalledTimes(2);
  });

  it('does not keep showing old good news when the backend stops answering', () => {
    const { wait } = open(of(health()), throwError(() => new Error('down')));
    wait(1);
    const el = wait(10_000);
    expect(el.textContent).toContain('backend is not answering');
    expect(el.querySelectorAll('.parts li').length).toBe(0);
  });
});
