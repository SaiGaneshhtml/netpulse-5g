import { Routes } from '@angular/router';
import { requireGuest, signedOutOnly } from './core/guards';

export const routes: Routes = [
  { path: '', pathMatch: 'full', canActivate: [signedOutOnly], title: 'NetPulse 5G', loadComponent: () => import('./pages/landing/landing').then(m => m.Landing) },
  { path: 'login', canActivate: [signedOutOnly], title: 'Sign in | NetPulse 5G', loadComponent: () => import('./pages/auth/login').then(m => m.Login) },
  { path: 'signup', canActivate: [signedOutOnly], title: 'Create account | NetPulse 5G', loadComponent: () => import('./pages/auth/signup').then(m => m.Signup) },
  {
    path: '',
    canActivate: [requireGuest],
    loadComponent: () => import('./shell/shell').then(m => m.Shell),
    children: [
      { path: 'overview', title: 'Overview | NetPulse 5G', loadComponent: () => import('./pages/overview/overview').then(m => m.Overview) },
      ...[['kpis', 'KPIs'], ['alarms', 'Alarms'], ['inventory', 'Inventory']].map(([path, title]) => ({
        path, title: `${title} | NetPulse 5G`, data: { title }, loadComponent: () => import('./pages/coming-soon').then(m => m.ComingSoon)
      }))
    ]
  },
  { path: '**', redirectTo: '' }
];
