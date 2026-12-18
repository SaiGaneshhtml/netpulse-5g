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
});
