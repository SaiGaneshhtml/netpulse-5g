import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { fakeToken } from './auth.service.spec';
import { AuthService } from './auth.service';
import { authInterceptor } from './auth.interceptor';

function setup() {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()]
  });
  return { auth: TestBed.inject(AuthService), http: TestBed.inject(HttpClient), controller: TestBed.inject(HttpTestingController) };
}

describe('authInterceptor', () => {
  beforeEach(() => sessionStorage.clear());

  it('adds the token to API requests', () => {
    sessionStorage.setItem('netpulse.session', JSON.stringify({ token: fakeToken(), user: { username: 'sam', role: 'user' } }));
    const { http, controller, auth } = setup();
    http.get('/api/overview').subscribe();
    expect(controller.expectOne('/api/overview').request.headers.get('Authorization')).toBe(`Bearer ${auth.token()}`);
  });

  it('does not send the token to the sign-in endpoints or other sites', () => {
    sessionStorage.setItem('netpulse.session', JSON.stringify({ token: fakeToken(), user: { username: 'sam', role: 'user' } }));
    const { http, controller } = setup();
    http.post('/api/auth/login', {}).subscribe();
    http.get('https://example.com/data').subscribe();
    expect(controller.expectOne('/api/auth/login').request.headers.has('Authorization')).toBe(false);
    expect(controller.expectOne('https://example.com/data').request.headers.has('Authorization')).toBe(false);
  });

  it('signs out when the server says the session is no longer valid', () => {
    sessionStorage.setItem('netpulse.session', JSON.stringify({ token: fakeToken(), user: { username: 'sam', role: 'user' } }));
    const { http, controller, auth } = setup();
    const logout = vi.spyOn(auth, 'logout').mockImplementation(() => undefined);
    http.get('/api/overview').subscribe({ error: () => undefined });
    controller.expectOne('/api/overview').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(logout).toHaveBeenCalledWith('expired');
  });

  it('keeps a failed sign-in on the login page', () => {
    const { http, controller, auth } = setup();
    const logout = vi.spyOn(auth, 'logout').mockImplementation(() => undefined);
    http.post('/api/auth/login', {}).subscribe({ error: () => undefined });
    controller.expectOne('/api/auth/login').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(logout).not.toHaveBeenCalled();
  });

  it('sends API requests to the backend address from config.js, with the token', () => {
    window.__NETPULSE__ = { apiUrl: 'https://netpulse-api.onrender.com/' };
    try {
      sessionStorage.setItem('netpulse.session', JSON.stringify({ token: fakeToken(), user: { username: 'sam', role: 'user' } }));
      const { http, controller } = setup();
      http.get('/api/overview').subscribe();
      http.post('/api/auth/login', {}).subscribe();
      const request = controller.expectOne('https://netpulse-api.onrender.com/api/overview').request;
      expect(request.headers.get('Authorization')).toMatch(/^Bearer /);
      expect(controller.expectOne('https://netpulse-api.onrender.com/api/auth/login').request.headers.has('Authorization')).toBe(false);
    } finally {
      delete window.__NETPULSE__;
    }
  });

  it('ignores an api address that is not a web address', () => {
    window.__NETPULSE__ = { apiUrl: 'javascript:alert(1)' };
    try {
      const { http, controller } = setup();
      http.get('/api/overview').subscribe();
      controller.expectOne('/api/overview');
    } finally {
      delete window.__NETPULSE__;
    }
  });
});
