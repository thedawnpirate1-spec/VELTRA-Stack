import { Component, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { AuthService } from '../core/services/auth-service';
import { api } from '../core/services/api';
import { serverMessage, t, Text } from '../core/i18n/language';
import { AuthFrame } from '../shared/auth-frame/auth-frame';
import { Button } from '../shared/button/button';
import { Field, FieldControl } from '../shared/field/field';

const HEADINGS: Record<string, Text> = {
  forgot: 'Forgot password?',
  verify: 'Confirm email',
  reset: 'Reset password',
};

const FAILURES: Record<string, Text> = {
  delete: 'Check your password and type DELETE to confirm.',
  profile: 'Could not save your name. Please try again.',
  forgot: 'Check your email address and try again.',
};

@Component({
  selector: 'app-account',
  imports: [AuthFrame, Button, Field, FieldControl, FormsModule, NgTemplateOutlet, RouterLink],
  templateUrl: './account.html',
  styleUrl: './account.scss',
})
export class Account {
  auth = inject(AuthService);
  router = inject(Router);
  mode = inject(ActivatedRoute).snapshot.routeConfig?.path;
  protected readonly t = t;
  protected readonly heading = HEADINGS[this.mode ?? ''];
  name = this.auth.userName();
  email = '';
  completed = signal(false);
  private fragment = inject(ActivatedRoute).snapshot.fragment;
  password = '';
  confirmation = '';
  busy = signal(false);
  message = signal<Text | ''>('');
  removing = signal(false);

  async submit(action: string) {
    if (this.busy()) return;
    this.busy.set(true);
    this.message.set('');
    try {
      await this.auth.ready;
      if (action === 'forgot') {
        await api('auth/forgot/', 'POST', { email: this.email.trim() });
        this.message.set(
          'If an active account matches, a link will arrive by email. It expires in one hour.',
        );
        this.completed.set(true);
      } else if (action === 'reset' || action === 'verify') {
        const [uid, token] = this.fragment?.split('/') ?? [];
        await api('auth/' + action + '/', 'POST', { uid, token, password: this.password });
        if (action === 'reset') await this.auth.afterReset();
        this.password = this.confirmation = '';
        this.completed.set(true);
        this.message.set(
          action === 'reset'
            ? 'Password changed. Log in with your new password.'
            : 'Email confirmed. You can now log in.',
        );
        history.replaceState(history.state, '', location.pathname);
      } else if (action === 'profile') {
        const result = await api<{ name: string }>('auth/profile/', 'POST', { name: this.name });
        this.auth.rename(result.name);
        this.message.set('Name saved.');
      } else if (action === 'delete') {
        await this.auth.deleteAccount(this.password, this.confirmation);
        await this.router.navigateByUrl('/login', { replaceUrl: true });
      }
    } catch (error) {
      this.message.set(failureMessage(action, error));
    } finally {
      this.busy.set(false);
    }
  }
}

function failureMessage(action: string, error: unknown): Text {
  const { status, body } = error as { status?: number; body?: { password?: string[] } };
  if (body?.password?.length) {
    return serverMessage(new Error(body.password[0]), 'Choose a longer and less common password.');
  }
  if (status === 429) return 'Too many requests. Please try again later.';
  if (status === 409) {
    return 'In Workspaces, delete solo teams and transfer ownership if only viewers would remain.';
  }
  if (FAILURES[action]) return FAILURES[action];
  return status === 400
    ? 'Invalid or expired link. Request a new one.'
    : 'Connection failed. Please try again.';
}
