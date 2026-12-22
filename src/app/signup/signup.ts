import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { t, Text } from '../core/i18n/language';
import { AuthService } from '../core/services/auth-service';
import { validateEmailValue } from '../core/utils/validation.utils';
import { AuthFrame } from '../shared/auth-frame/auth-frame';
import { Button } from '../shared/button/button';
import { Field, FieldControl } from '../shared/field/field';

/** Registration. The password is chosen later through a link sent by email. */
@Component({
  selector: 'app-signup',
  imports: [AuthFrame, Button, Field, FieldControl, FormsModule, RouterLink],
  templateUrl: './signup.html',
  styleUrl: './signup.scss',
})
export class Signup {
  private readonly auth = inject(AuthService);
  protected readonly t = t;

  name = '';
  email = '';
  acceptedPrivacy = false;

  readonly isLoading = signal(false);
  readonly linkSent = signal(false);
  readonly nameError = signal<Text | ''>('');
  readonly emailError = signal<Text | ''>('');
  readonly privacyError = signal<Text | ''>('');

  async onSignup() {
    this.linkSent.set(false);
    if (!this.validate()) return;
    this.isLoading.set(true);
    try {
      await this.auth.signUp(this.email.trim(), this.name.trim());
      this.linkSent.set(true);
    } catch (error) {
      const isRateLimited = (error as { status?: number }).status === 429;
      this.emailError.set(
        isRateLimited
          ? 'Too many requests. Please try again later.'
          : 'Check your details and try again.',
      );
    } finally {
      this.isLoading.set(false);
    }
  }

  private validate(): boolean {
    this.nameError.set(this.name.trim() ? '' : 'This field is required');
    this.emailError.set(validateEmailValue(this.email));
    this.privacyError.set(
      this.acceptedPrivacy ? '' : 'Please confirm that you have read the privacy policy.',
    );
    return !this.nameError() && !this.emailError() && !this.privacyError();
  }
}
