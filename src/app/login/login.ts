import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { t, Text } from '../core/i18n/language';
import { AuthService } from '../core/services/auth-service';
import { AuthFrame } from '../shared/auth-frame/auth-frame';
import { Button } from '../shared/button/button';
import { Field, FieldControl } from '../shared/field/field';
import { Icon } from '../shared/icon/icon';

/** Login with an account or as a guest on the shared demo board. */
@Component({
  selector: 'app-login',
  imports: [AuthFrame, Button, Field, FieldControl, FormsModule, Icon, RouterLink],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly t = t;

  email = '';
  password = '';
  readonly showPassword = signal(false);
  readonly emailError = signal<Text | ''>('');
  readonly passwordError = signal<Text | ''>('');
  readonly isLoading = signal(false);

  validateEmail() {
    this.emailError.set(this.email.trim() ? '' : 'This field is required');
  }

  validatePassword() {
    this.passwordError.set(this.password ? '' : 'This field is required');
  }

  async onLogin() {
    this.validateEmail();
    this.validatePassword();
    if (this.emailError() || this.passwordError()) return;

    const target = sessionStorage.getItem('joinInvite') ? '/workspaces' : '/summary';
    await this.startSession(
      () => this.auth.login(this.email.trim(), this.password),
      target,
      'Check your email and password. Please try again.',
    );
  }

  async onGuestLogin() {
    await this.startSession(
      () => this.auth.guestLogin(),
      '/summary',
      'Guest login failed. Please try again.',
    );
  }

  private async startSession(logIn: () => Promise<void>, target: string, failure: Text) {
    if (this.isLoading()) return;
    this.isLoading.set(true);
    this.clearErrors();
    try {
      await logIn();
      await this.router.navigateByUrl(target);
    } catch (error) {
      const isRateLimited = (error as { status?: number }).status === 429;
      this.passwordError.set(
        isRateLimited ? 'Too many requests. Please try again later.' : failure,
      );
    } finally {
      this.isLoading.set(false);
    }
  }

  clearErrors() {
    this.emailError.set('');
    this.passwordError.set('');
  }
}
