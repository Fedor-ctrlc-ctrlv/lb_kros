import { Routes } from '@angular/router';

import { authGuard } from './core/auth/auth.guard';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'hosts',
  },
  {
    path: 'login',
    loadComponent: () =>
      import('./features/login/login').then((m) => m.Login),
    title: 'Вход — Linux Audit',
  },
  {
    path: 'hosts',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/hosts/hosts').then((m) => m.Hosts),
    title: 'Машины — Linux Audit',
  },
  {
    path: 'overview',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/overview/overview').then((m) => m.Overview),
    title: 'Обзор — Linux Audit',
  },
  {
  path: 'hosts/:id',
  canActivate: [authGuard],
  loadComponent: () =>
    import('./features/host-detail/host-detail')
      .then((m) => m.HostDetail),
  title: 'Машина — Linux Audit',
},

{
  path: 'analyses/:id',
  canActivate: [authGuard],
  loadComponent: () =>
    import('./features/analysis-report/analysis-report')
      .then((m) => m.AnalysisReport),
  title: 'Отчёт анализа — Linux Audit',
},

  {
    path: '**',
    redirectTo: 'hosts',
  },
];