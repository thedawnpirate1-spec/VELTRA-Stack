import { inject } from '@angular/core';
import { AuthService } from './core/services/auth-service';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { Text } from './core/i18n/language';
import { authGuard } from './core/services/auth.guard';

const memberGuard: CanActivateFn = async (route) => {
  const auth = inject(AuthService),
    router = inject(Router);
  if (route.routeConfig?.path === 'workspaces' && route.fragment)
    sessionStorage.setItem('joinInvite', route.fragment);
  await auth.ready;
  return auth.member() || router.createUrlTree(['/login']);
};

/** Without chats between accounts there is no messages page. Guests always have the sample chats. */
const chatGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.ready;
  return !auth.member() || auth.chatEnabled() || router.createUrlTree(['/summary']);
};

/** Checks at build time that a route title has a translation. */
const pageTitle = (text: Text) => text;

/** Top-level route table; all pages except login/signup/help/legal require authentication. */
export const routes: Routes = [
  ...['forgot', 'reset', 'verify'].map((path) => ({
    path,
    loadComponent: () => import('./account/account').then((m) => m.Account),
  })),
  {
    path: 'profile',
    title: pageTitle('My profile'),
    loadComponent: () => import('./account/account').then((m) => m.Account),
    canActivate: [memberGuard],
  },
  {
    path: 'workspaces',
    title: pageTitle('Workspaces'),
    loadComponent: () => import('./workspaces/workspaces').then((m) => m.Workspaces),
    canActivate: [memberGuard],
  },

  {
    path: '',
    redirectTo: 'login',
    pathMatch: 'full',
  },
  {
    path: 'login',
    title: pageTitle('Log in'),
    loadComponent: () => import('./login/login').then((m) => m.Login),
  },
  {
    path: 'summary',
    title: pageTitle('Overview'),
    loadComponent: () => import('./summary/summary').then((m) => m.Summary),
    canActivate: [authGuard],
  },
  {
    path: 'today',
    title: pageTitle('Today'),
    loadComponent: () => import('./today/today').then((m) => m.Today),
    canActivate: [authGuard],
  },
  {
    path: 'news',
    title: pageTitle('Updates'),
    loadComponent: () => import('./news/news-page').then((m) => m.NewsPage),
    canActivate: [authGuard],
  },
  {
    path: 'messages',
    title: pageTitle('Messages'),
    loadComponent: () => import('./messages/messages').then((m) => m.Messages),
    canActivate: [authGuard, chatGuard],
  },
  {
    path: 'contacts',
    title: pageTitle('Contacts'),
    loadComponent: () => import('./contacts/contacts').then((m) => m.Contacts),
    canActivate: [authGuard],
  },
  {
    path: 'board',
    title: pageTitle('Board'),
    loadComponent: () => import('./board/board').then((m) => m.Board),
    canActivate: [authGuard],
  },
  {
    path: 'add-task',
    title: pageTitle('Add task'),
    loadComponent: () => import('./add-task/add-task').then((m) => m.AddTask),
    canActivate: [authGuard],
  },
  {
    path: 'help',
    title: pageTitle('Help'),
    loadComponent: () => import('./help/help').then((m) => m.Help),
  },
  {
    path: 'privacy-policy',
    title: pageTitle('Privacy Policy'),
    loadComponent: () => import('./privacy-policy/privacy-policy').then((m) => m.PrivacyPolicy),
  },
  {
    path: 'legal-notice',
    title: pageTitle('Legal notice'),
    loadComponent: () => import('./legal-notice/legal-notice').then((m) => m.LegalNotice),
  },
  {
    path: 'signup',
    title: pageTitle('Sign up'),
    loadComponent: () => import('./signup/signup').then((m) => m.Signup),
  },
  {
    path: '**',
    redirectTo: 'login',
  },
];
