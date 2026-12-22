// @vitest-environment jsdom
import '@angular/compiler';
import { ChangeDetectorRef, Injector, runInInjectionContext } from '@angular/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AuthService } from '../core/services/auth-service';
import { ContactService } from '../core/services/contact.service';
import { TaskService } from '../core/services/task.service';
import { ToastService } from '../core/services/toast.service';
import { Summary } from './summary';

const originalWidth = window.innerWidth;
let injector: Injector;
let auth: AuthService;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('BroadcastChannel', undefined);
  window.innerWidth = 390;
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ name: 'Sample Member' })),
  );
  // The class is created without rendering, so plain Vitest can run it as well.
  injector = Injector.create({
    providers: [
      {
        provide: TaskService,
        useValue: { getTasks: vi.fn().mockResolvedValue([]), clearCache: vi.fn() },
      },
      { provide: ContactService, useValue: { clearCache: vi.fn() } },
      { provide: ToastService, useValue: {} },
      { provide: ChangeDetectorRef, useValue: { detectChanges: vi.fn() } },
      {
        provide: AuthService,
        useFactory: () => runInInjectionContext(injector, () => new AuthService()),
      },
    ],
  });
  auth = injector.get(AuthService);
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  window.innerWidth = originalWidth;
});

const openSummary = async () => {
  const summary = runInInjectionContext(injector, () => new Summary());
  await summary.ngOnInit();
  return summary;
};

it('greets once after a login and again after the next one', async () => {
  auth.justLoggedIn = true;

  expect((await openSummary()).showMobileGreetingOverlay).toBe(true);
  expect((await openSummary()).showMobileGreetingOverlay).toBe(false);

  await auth.logout();
  await auth.guestLogin();
  auth.justLoggedIn = true;
  expect((await openSummary()).showMobileGreetingOverlay).toBe(true);
});

it('drops an unused greeting on logout', async () => {
  auth.justLoggedIn = true;
  await auth.logout();

  expect((await openSummary()).showMobileGreetingOverlay).toBe(false);
});

it('hides the greeting after two seconds', async () => {
  auth.justLoggedIn = true;
  const summary = await openSummary();
  vi.advanceTimersByTime(2000);

  expect(summary.showMobileGreetingOverlay).toBe(false);
});
