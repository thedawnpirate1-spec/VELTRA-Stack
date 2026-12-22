// @vitest-environment jsdom
import '@angular/compiler';
import { Injector, runInInjectionContext } from '@angular/core';
import { Router } from '@angular/router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AuthService } from '../core/services/auth-service';
import { Login } from './login';

const auth = {
  justLoggedIn: false,
  login: vi.fn(),
  guestLogin: vi.fn(),
};
const navigate = vi.fn();

// The class is created without rendering, so plain Vitest can run it as well.
const injector = Injector.create({
  providers: [
    { provide: AuthService, useValue: auth },
    { provide: Router, useValue: { navigateByUrl: navigate } },
  ],
});

beforeEach(() => {
  vi.useFakeTimers();
  sessionStorage.clear();
  localStorage.clear();
  auth.justLoggedIn = false;
  auth.login.mockReset().mockResolvedValue(undefined);
  auth.guestLogin.mockReset().mockResolvedValue(undefined);
  navigate.mockReset().mockResolvedValue(true);
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
});

const createLogin = () => runInInjectionContext(injector, () => new Login());

const signIn = async () => {
  const login = createLogin();
  login.email = 'member@example.com';
  login.password = 'sample-password';
  await login.onLogin();
};

it('plays the intro until it finished once, without storing anything', () => {
  const interrupted = createLogin();
  vi.advanceTimersByTime(500);
  interrupted.ngOnDestroy();
  vi.advanceTimersByTime(1000);

  const complete = createLogin();
  expect(complete.playIntroAnimation).toBe(true);
  vi.advanceTimersByTime(1000);
  complete.ngOnDestroy();

  expect(createLogin().playIntroAnimation).toBe(false);
  expect(sessionStorage.length + localStorage.length).toBe(0);
});

it('marks a guest login in memory only', async () => {
  await createLogin().onGuestLogin();

  expect(auth.justLoggedIn).toBe(true);
  expect(navigate).toHaveBeenCalledWith('/summary');
  expect(sessionStorage.length + localStorage.length).toBe(0);
});

it('marks a member login in memory only', async () => {
  await signIn();

  expect(auth.justLoggedIn).toBe(true);
  expect(navigate).toHaveBeenCalledWith('/summary');
  expect(sessionStorage.length + localStorage.length).toBe(0);
});

it('opens a pending invitation after a member login', async () => {
  sessionStorage.setItem('joinInvite', 'sample-token');
  await signIn();

  expect(navigate).toHaveBeenCalledWith('/workspaces');
});

it('does not mark a failed login', async () => {
  auth.login.mockRejectedValue(new Error('rejected'));
  await signIn();

  expect(auth.justLoggedIn).toBe(false);
});
