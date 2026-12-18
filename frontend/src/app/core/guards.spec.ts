import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { AuthService } from './auth.service';
import { Role } from './models';
import { requireAdmin, requireGuest, requireUser, safeNext, signedOutOnly } from './guards';

function run(guard: typeof requireGuest, role: Role | null, url = '/kpis') {
  TestBed.resetTestingModule();
  const user = signal(role ? { username: 'x', role } : null);
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: AuthService, useValue: { user, hasRole: (...roles: Role[]) => !!role && roles.includes(role) } }]
  });
  const result = TestBed.runInInjectionContext(() => guard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot));
  return { result, router: TestBed.inject(Router) };
}

describe('route guards', () => {
  it('sends signed-out people to login and remembers where they were going', () => {
    const { result, router } = run(requireGuest, null, '/kpis');
    expect(router.serializeUrl(result as UrlTree)).toBe('/login?next=%2Fkpis');
  });

  it('lets every role into the demo screens', () => {
    for (const role of ['guest', 'user', 'admin'] as Role[]) expect(run(requireGuest, role).result).toBe(true);
  });

  it('keeps guests out of user screens', () => {
    const { result, router } = run(requireUser, 'guest');
    expect(router.serializeUrl(result as UrlTree)).toBe('/overview?denied=1');
    expect(run(requireUser, 'user').result).toBe(true);
    expect(run(requireUser, 'admin').result).toBe(true);
  });

  it('keeps everyone but admins out of admin screens', () => {
    expect(run(requireAdmin, 'user').result).not.toBe(true);
    expect(run(requireAdmin, 'admin').result).toBe(true);
  });

  it('keeps signed-in people off the landing, login and sign-up pages', () => {
    expect(run(signedOutOnly, null).result).toBe(true);
    const { result, router } = run(signedOutOnly, 'user');
    expect(router.serializeUrl(result as UrlTree)).toBe('/overview');
  });
});

describe('safeNext', () => {
  it('allows paths inside the app', () => {
    expect(safeNext('/kpis?x=1')).toBe('/kpis?x=1');
  });

  it('rejects links that lead elsewhere', () => {
    for (const bad of ['//evil.example', 'https://evil.example', '/\\evil', null, 42]) expect(safeNext(bad)).toBe('/overview');
  });
});
