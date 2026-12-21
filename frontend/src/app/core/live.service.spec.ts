import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { LiveService } from './live.service';
import { AuthService } from './auth.service';

const overview = { label: 'Demo', time: '2026-01-01T00:00:00.000Z', sites: [], kpis: {}, alarms: [] };

/** A stream that stays open after its messages, like the real one. */
function streamOf(...chunks: string[]): Response {
  const encoder = new TextEncoder();
  return new Response(new ReadableStream({ start(c) { chunks.forEach(x => c.enqueue(encoder.encode(x))); } }), { status: 200 });
}

const settle = () => new Promise(resolve => setTimeout(resolve, 20));

describe('LiveService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient()] });
    vi.spyOn(TestBed.inject(AuthService), 'token').mockReturnValue('abc');
  });
  afterEach(() => vi.restoreAllMocks());

  it('reads updates, even when a message arrives in pieces', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      streamOf('data: ', JSON.stringify(overview).slice(0, 20), JSON.stringify(overview).slice(20) + '\n\n')
    );
    const live = TestBed.inject(LiveService);
    live.start();
    await settle();
    live.stop();

    expect(fetchSpy.mock.calls[0][0]).toBe('/api/stream');
    expect((fetchSpy.mock.calls[0][1]?.headers as Record<string, string>)['Authorization']).toBe('Bearer abc');
    expect(live.data()?.label).toBe('Demo');
    expect(live.state()).toBe('live');
  });

  it('ignores a message that is not valid', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(streamOf('data: {oops\n\n'));
    const live = TestBed.inject(LiveService);
    live.start();
    await settle();
    live.stop();
    expect(live.data()).toBeNull();
  });

  it('reports offline when the stream ends', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(new ReadableStream({ start(c) { c.close(); } }), { status: 200 }));
    const live = TestBed.inject(LiveService);
    live.start();
    await settle();
    live.stop();
    expect(live.state()).toBe('offline');
  });

  it('reports offline when the server cannot be reached', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    const live = TestBed.inject(LiveService);
    live.start();
    await settle();
    live.stop();
    expect(live.state()).toBe('offline');
  });

  it('signs out when the session is no longer valid', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 401 }));
    const logout = vi.spyOn(TestBed.inject(AuthService), 'logout').mockImplementation(() => undefined);
    const live = TestBed.inject(LiveService);
    live.start();
    await settle();
    live.stop();
    expect(logout).toHaveBeenCalledWith('expired');
  });

  describe('when the stream does not work', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    /** Behaves like a proxy that holds the stream back: it stays open and says nothing until aborted. */
    function silentStream(init?: RequestInit): Promise<Response> {
      return Promise.resolve(new Response(new ReadableStream({
        start(controller) { init?.signal?.addEventListener('abort', () => controller.error(new DOMException('aborted', 'AbortError'))); }
      }), { status: 200 }));
    }
    const route = (stream: (init?: RequestInit) => Promise<Response>) => vi.spyOn(globalThis, 'fetch').mockImplementation(((url: string, init?: RequestInit) =>
      url.endsWith('/api/overview') ? Promise.resolve(new Response(JSON.stringify(overview), { status: 200 })) : stream(init)) as typeof fetch);

    it('falls back to asking every 5 seconds when the stream keeps failing', async () => {
      const fetchSpy = route(() => Promise.reject(new TypeError('Failed to fetch')));
      const live = TestBed.inject(LiveService);
      live.start();
      await vi.advanceTimersByTimeAsync(2100);
      expect(live.transport()).toBe('polling');
      expect(live.state()).toBe('live');
      expect(live.data()?.label).toBe('Demo');

      const before = fetchSpy.mock.calls.filter(c => String(c[0]).endsWith('/api/overview')).length;
      await vi.advanceTimersByTimeAsync(10100);
      expect(fetchSpy.mock.calls.filter(c => String(c[0]).endsWith('/api/overview')).length).toBe(before + 2);
      live.stop();
    });

    it('falls back when the stream stays open but silent', async () => {
      route(silentStream);
      const live = TestBed.inject(LiveService);
      live.start();
      await vi.advanceTimersByTimeAsync(12100 + 2100 + 12100);
      expect(live.transport()).toBe('polling');
      expect(live.data()?.label).toBe('Demo');
      live.stop();
    });

    it('goes back to the stream when it starts working again', async () => {
      let working = false;
      const fetchSpy = route(init => (working ? Promise.resolve(streamOf(`data: ${JSON.stringify(overview)}\n\n`)) : Promise.reject(new TypeError('Failed to fetch'))));
      const live = TestBed.inject(LiveService);
      live.start();
      await vi.advanceTimersByTimeAsync(2100);
      expect(live.transport()).toBe('polling');
      working = true;
      await vi.advanceTimersByTimeAsync(60500);
      expect(live.transport()).toBe('stream');
      const polls = fetchSpy.mock.calls.filter(c => String(c[0]).endsWith('/api/overview')).length;
      await vi.advanceTimersByTimeAsync(20000);
      expect(fetchSpy.mock.calls.filter(c => String(c[0]).endsWith('/api/overview')).length).toBe(polls);
      live.stop();
    });

    it('signs out when polling is told the session ended', async () => {
      vi.spyOn(globalThis, 'fetch').mockImplementation(((url: string) =>
        url.endsWith('/api/overview') ? Promise.resolve(new Response(null, { status: 401 })) : Promise.reject(new TypeError('Failed to fetch'))) as typeof fetch);
      const logout = vi.spyOn(TestBed.inject(AuthService), 'logout').mockImplementation(() => undefined);
      const live = TestBed.inject(LiveService);
      live.start();
      await vi.advanceTimersByTimeAsync(2100);
      expect(logout).toHaveBeenCalledWith('expired');
      live.stop();
    });
  });
});
