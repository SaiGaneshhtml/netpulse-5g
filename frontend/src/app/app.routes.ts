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
      { path: 'kpis', title: 'KPIs | NetPulse 5G', loadComponent: () => import('./pages/kpis/kpis').then(m => m.Kpis) },
      { path: 'alarms', title: 'Alarms | NetPulse 5G', loadComponent: () => import('./pages/alarms/alarms').then(m => m.Alarms) },
      { path: 'guide', title: 'Guide | NetPulse 5G', loadComponent: () => import('./pages/guide/guide').then(m => m.Guide) },
      { path: 'inventory', title: 'Inventory | NetPulse 5G', loadComponent: () => import('./pages/inventory/inventory').then(m => m.Inventory) }
    ]
  },
  { path: '**', redirectTo: '' }
];
