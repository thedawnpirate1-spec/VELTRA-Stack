// @vitest-environment jsdom
import '@angular/compiler';
import { Injector, runInInjectionContext } from '@angular/core';
import { Router } from '@angular/router';
import { beforeEach, expect, it, vi } from 'vitest';
import { AuthService } from '../core/services/auth-service';
import { Login } from './login';

const auth = {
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
  sessionStorage.clear();
  localStorage.clear();
  auth.login.mockReset().mockResolvedValue(undefined);
  auth.guestLogin.mockReset().mockResolvedValue(undefined);
  navigate.mockReset().mockResolvedValue(true);
});

const createLogin = () => runInInjectionContext(injector, () => new Login());

const signIn = async () => {
  const login = createLogin();
  login.email = 'member@example.com';
  login.password = 'sample-password';
  await login.onLogin();
  return login;
};

it('opens the overview after a guest login', async () => {
  await createLogin().onGuestLogin();

  expect(navigate).toHaveBeenCalledWith('/summary');
  expect(sessionStorage.length + localStorage.length).toBe(0);
});

it('opens the overview after a member login', async () => {
  await signIn();

  expect(navigate).toHaveBeenCalledWith('/summary');
  expect(sessionStorage.length + localStorage.length).toBe(0);
});

it('opens a pending invitation after a member login', async () => {
  sessionStorage.setItem('joinInvite', 'sample-token');
  await signIn();

  expect(navigate).toHaveBeenCalledWith('/workspaces');
});

it('stays on the page and explains a failed login', async () => {
  auth.login.mockRejectedValue(new Error('rejected'));
  const login = await signIn();

  expect(navigate).not.toHaveBeenCalled();
  expect(login.passwordError()).toBe('Check your email and password. Please try again.');
  expect(login.isLoading()).toBe(false);
});
