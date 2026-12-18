import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, map, throwError } from 'rxjs';
import { Role, Session } from './models';

const STORAGE_KEY = 'netpulse.session';

/** Reads the expiry time from a token. Only used to drop an old session; the server still checks every request. */
function expiresAt(token: string): number {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return typeof payload.exp === 'number' ? payload.exp * 1000 : 0;
  } catch {
    return 0;
  }
}

function stored(): Session | null {
  try {
    const session = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null') as Session | null;
    return session && expiresAt(session.token) > Date.now() ? session : null;
  } catch {
    return null;
  }
}

/** Turns an HTTP failure into a sentence a person can act on. */
export function messageOf(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) return "Can't reach the server. Check that the backend is running, then try again.";
    const message = (error.error as { message?: string } | null)?.message;
    if (message) return message;
  }
  return 'Something went wrong. Please try again.';
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly session = signal<Session | null>(stored());

  readonly user = computed(() => this.session()?.user ?? null);
  readonly role = computed<Role | null>(() => this.user()?.role ?? null);
  readonly isGuest = computed(() => this.role() === 'guest');

  token(): string | null {
    return this.session()?.token ?? null;
  }

  hasRole(...roles: Role[]): boolean {
    const role = this.role();
    return role !== null && roles.includes(role);
  }

  login(username: string, password: string): Observable<void> {
    return this.start('/api/auth/login', { username, password });
  }

  signup(username: string, password: string): Observable<void> {
    return this.start('/api/auth/signup', { username, password });
  }

  guest(): Observable<void> {
    return this.start('/api/auth/guest', {});
  }

  logout(reason: 'signed-out' | 'expired' = 'signed-out', destination = '/login'): void {
    sessionStorage.removeItem(STORAGE_KEY);
    this.session.set(null);
    void this.router.navigate([destination], destination === '/login' ? { queryParams: { reason } } : {});
  }

  private start(url: string, body: object): Observable<void> {
    return this.http.post<Session>(url, body).pipe(
      map(session => {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
        this.session.set(session);
      }),
      catchError((error: unknown) => throwError(() => error))
    );
  }
}
