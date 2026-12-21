import { Injectable, inject, signal } from '@angular/core';
import { apiUrl } from './api-url';
import { AuthService } from './auth.service';
import { Overview } from './models';

export type Connection = 'connecting' | 'live' | 'offline';
/** "stream" is the instant feed. "polling" asks every 5 seconds, for networks where a proxy holds the stream back. */
export type Transport = 'stream' | 'polling';

const POLL_MS = 5000;
/** The server sends a value every 5 seconds. Silence for this long means something is holding the stream back. */
const STALL_MS = 12000;
/** While polling, try the stream again after this many polls (about a minute). */
const PROBE_EVERY = 12;

/**
 * Receives the server's live updates. It prefers server-sent events (read with fetch, so the token stays in a header).
 * If the stream keeps failing or goes quiet, for example behind a proxy that buffers it, it falls back to asking
 * for the overview every 5 seconds, and tries the stream again now and then.
 */
@Injectable({ providedIn: 'root' })
export class LiveService {
  private readonly auth = inject(AuthService);
  private abort: AbortController | null = null;
  private probe: AbortController | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private failures = 0;
  private polls = 0;

  readonly data = signal<Overview | null>(null);
  readonly state = signal<Connection>('connecting');
  readonly transport = signal<Transport>('stream');

  start(): void {
    this.stop();
    this.state.set('connecting');
    this.transport.set('stream');
    this.failures = 0;
    void this.connect(false);
  }

  stop(): void {
    this.abort?.abort();
    this.probe?.abort();
    this.abort = this.probe = null;
    if (this.retry) clearTimeout(this.retry);
    if (this.pollTimer) clearTimeout(this.pollTimer);
    this.retry = this.pollTimer = null;
  }

  private headers(): Record<string, string> {
    return { Authorization: `Bearer ${this.auth.token() ?? ''}` };
  }

  /** One attempt at the stream. A probe is an attempt made while polling; it never disturbs the polling if it fails. */
  private async connect(probe: boolean): Promise<void> {
    const abort = new AbortController();
    let probing = probe;
    if (probing) { this.probe?.abort(); this.probe = abort; } else this.abort = abort;
    let watchdog = setTimeout(() => abort.abort(), STALL_MS);
    const alive = () => { clearTimeout(watchdog); watchdog = setTimeout(() => abort.abort(), STALL_MS); };
    try {
      const response = await fetch(apiUrl('/api/stream'), { headers: this.headers(), signal: abort.signal });
      if (response.status === 401) return this.auth.logout('expired');
      if (!response.ok || !response.body) throw new Error(`Stream failed with ${response.status}`);

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const messages = buffer.split('\n\n');
        buffer = messages.pop() ?? '';
        for (const message of messages) {
          if (this.receive(message)) {
            alive();
            if (probing) { probing = false; this.promote(abort); }
          }
        }
      }
      throw new Error('Stream ended');
    } catch {
      clearTimeout(watchdog);
      if (probing) return; // the polling carries on
      if (this.abort !== abort) return; // stop() or a newer start() replaced this attempt
      this.failures++;
      if (this.failures >= 2) return this.startPolling();
      this.state.set('offline');
      this.retry = setTimeout(() => void this.connect(false), 1000 * 2 ** this.failures);
    } finally {
      clearTimeout(watchdog);
    }
  }

  /** A probe worked: the stream is back, so stop polling and keep this connection. */
  private promote(abort: AbortController): void {
    if (this.pollTimer) clearTimeout(this.pollTimer);
    this.pollTimer = null;
    this.abort = abort;
    this.probe = null;
    this.failures = 0;
    this.transport.set('stream');
  }

  private startPolling(): void {
    this.transport.set('polling');
    this.polls = 0;
    void this.poll();
  }

  private async poll(): Promise<void> {
    if (this.transport() !== 'polling') return;
    try {
      const response = await fetch(apiUrl('/api/overview'), { headers: this.headers() });
      if (response.status === 401) return this.auth.logout('expired');
      if (!response.ok) throw new Error(`Overview failed with ${response.status}`);
      this.data.set((await response.json()) as Overview);
      this.state.set('live');
    } catch {
      this.state.set('offline');
    }
    if (this.transport() !== 'polling') return;
    if (++this.polls % PROBE_EVERY === 0) void this.connect(true);
    this.pollTimer = setTimeout(() => void this.poll(), POLL_MS);
  }

  /** Returns true when the message carried data. */
  private receive(message: string): boolean {
    const line = message.split('\n').find(l => l.startsWith('data: '));
    if (!line) return false;
    try {
      this.data.set(JSON.parse(line.slice(6)) as Overview);
      this.state.set('live');
      this.failures = 0;
      return true;
    } catch {
      return false; // The next message replaces it.
    }
  }
}
