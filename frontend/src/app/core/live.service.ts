import { Injectable, inject, signal } from '@angular/core';
import { AuthService } from './auth.service';
import { Overview } from './models';

export type Connection = 'connecting' | 'live' | 'offline';

/** Receives the server's live updates (server-sent events) with fetch, so the token stays in a header. */
@Injectable({ providedIn: 'root' })
export class LiveService {
  private readonly auth = inject(AuthService);
  private abort: AbortController | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private failures = 0;

  readonly data = signal<Overview | null>(null);
  readonly state = signal<Connection>('connecting');

  start(): void {
    this.stop();
    this.state.set('connecting');
    void this.connect();
  }

  stop(): void {
    this.abort?.abort();
    this.abort = null;
    if (this.retry) clearTimeout(this.retry);
    this.retry = null;
  }

  private async connect(): Promise<void> {
    const abort = (this.abort = new AbortController());
    try {
      const response = await fetch('/api/stream', {
        headers: { Authorization: `Bearer ${this.auth.token() ?? ''}` },
        signal: abort.signal
      });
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
        for (const message of messages) this.receive(message);
      }
      throw new Error('Stream ended');
    } catch {
      if (abort.signal.aborted) return;
      this.state.set('offline');
      this.failures++;
      this.retry = setTimeout(() => void this.connect(), Math.min(15000, 1000 * 2 ** this.failures));
    }
  }

  private receive(message: string): void {
    const line = message.split('\n').find(l => l.startsWith('data: '));
    if (!line) return;
    try {
      this.data.set(JSON.parse(line.slice(6)) as Overview);
      this.state.set('live');
      this.failures = 0;
    } catch {
      // Ignore a message that is not valid JSON; the next one replaces it.
    }
  }
}
