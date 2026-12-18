import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { Role } from './models';

/** Only allows paths inside this app, so a crafted link cannot send people elsewhere. */
export function safeNext(next: unknown): string {
  return typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') && !next.includes('\\') ? next : '/overview';
}

/** Signed-in people with one of the given roles may enter. Others go to sign-in, or home if their role is not enough. */
export const requireRole = (...roles: Role[]): CanActivateFn => (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.user()) return router.createUrlTree(['/login'], { queryParams: { next: state.url } });
  return auth.hasRole(...roles) || router.createUrlTree(['/overview'], { queryParams: { denied: 1 } });
};

export const requireGuest = requireRole('guest', 'user', 'admin');
export const requireUser = requireRole('user', 'admin');
export const requireAdmin = requireRole('admin');

/** Landing, login and sign-up are for people who are not signed in yet. */
export const signedOutOnly: CanActivateFn = () => {
  const auth = inject(AuthService);
  return !auth.user() || inject(Router).createUrlTree(['/overview']);
};
