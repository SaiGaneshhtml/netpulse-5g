import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService, messageOf } from './auth.service';
import { HttpErrorResponse } from '@angular/common/http';

/** A token whose payload carries the given expiry, in seconds. The signature is not checked on the client. */
export function fakeToken(expiresInSeconds = 3600): string {
  const encode = (value: object) => btoa(JSON.stringify(value)).replace(/=/g, '');
  return `${encode({ alg: 'HS256' })}.${encode({ exp: Math.floor(Date.now() / 1000) + expiresInSeconds })}.sig`;
}

function setup() {
  TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
  return { auth: TestBed.inject(AuthService), http: TestBed.inject(HttpTestingController), router: TestBed.inject(Router) };
}

describe('AuthService', () => {
  beforeEach(() => sessionStorage.clear());

  it('starts signed out', () => {
    const { auth } = setup();
    expect(auth.user()).toBeNull();
    expect(auth.token()).toBeNull();
  });

  it('signs in and keeps the session', () => {
    const { auth, http } = setup();
    auth.login('sam', 'secret-password').subscribe();
    const request = http.expectOne('/api/auth/login');
    expect(request.request.body).toEqual({ username: 'sam', password: 'secret-password' });
    request.flush({ token: fakeToken(), user: { username: 'sam', role: 'user' } });

    expect(auth.user()?.username).toBe('sam');
    expect(auth.hasRole('user', 'admin')).toBe(true);
    expect(auth.hasRole('admin')).toBe(false);
    expect(sessionStorage.getItem('netpulse.session')).toContain('sam');
  });

  it('opens a guest session', () => {
    const { auth, http } = setup();
    auth.guest().subscribe();
    http.expectOne('/api/auth/guest').flush({ token: fakeToken(), user: { username: 'guest', role: 'guest' } });
    expect(auth.isGuest()).toBe(true);
  });

  it('does not sign in when the server refuses', () => {
    const { auth, http } = setup();
    let failed = false;
    auth.login('sam', 'wrong').subscribe({ error: () => (failed = true) });
    http.expectOne('/api/auth/login').flush({ message: 'Invalid username or password.' }, { status: 401, statusText: 'Unauthorized' });
    expect(failed).toBe(true);
    expect(auth.user()).toBeNull();
  });

  it('signs out, clears storage and goes to the login page', () => {
    const { auth, http, router } = setup();
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    auth.login('sam', 'secret-password').subscribe();
    http.expectOne('/api/auth/login').flush({ token: fakeToken(), user: { username: 'sam', role: 'user' } });

    auth.logout();
    expect(auth.user()).toBeNull();
    expect(sessionStorage.getItem('netpulse.session')).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/login'], { queryParams: { reason: 'signed-out' } });
  });

  it('ignores an expired stored session', () => {
    sessionStorage.setItem('netpulse.session', JSON.stringify({ token: fakeToken(-60), user: { username: 'old', role: 'user' } }));
    expect(setup().auth.user()).toBeNull();
  });

  it('restores a valid stored session', () => {
    sessionStorage.setItem('netpulse.session', JSON.stringify({ token: fakeToken(), user: { username: 'sam', role: 'admin' } }));
    expect(setup().auth.role()).toBe('admin');
  });
});

describe('messageOf', () => {
  it('prefers the server message', () => {
    expect(messageOf(new HttpErrorResponse({ status: 409, error: { message: 'That username is taken.' } }))).toBe('That username is taken.');
  });

  it('explains an unreachable server', () => {
    expect(messageOf(new HttpErrorResponse({ status: 0 }))).toContain("Can't reach the server");
  });

  it('falls back to a general message', () => {
    expect(messageOf(new Error('boom'))).toBe('Something went wrong. Please try again.');
  });
});
