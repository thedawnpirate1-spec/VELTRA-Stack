import { Component, input } from '@angular/core';
import { language, t } from '../../core/i18n/language';
import { Button } from '../button/button';
import { Icon } from '../icon/icon';

/** Page with a longer text. Legal texts exist in English only and say so in the German interface. */
@Component({
  selector: 'app-document-page',
  imports: [Button, Icon],
  template: `
    <article class="page document">
      <button type="button" appButton="secondary" (click)="goBack()">
        <app-icon name="arrow-left" />
        {{ t('Back') }}
      </button>
      @if (englishOnly() && language() === 'de') {
        <p class="note">{{ t('This text is only available in English so far.') }}</p>
      }
      <div [attr.lang]="englishOnly() ? 'en' : null"><ng-content /></div>
    </article>
  `,
  styles: `
    app-icon {
      width: 19px;
      height: 19px;
    }

    .note {
      margin-top: 18px;
      padding: 12px 14px;
      border-radius: 10px;
      color: var(--color-text);
      background: var(--color-tint);
    }
  `,
})
export class DocumentPage {
  readonly englishOnly = input(false);
  protected readonly t = t;
  protected readonly language = language;

  protected goBack() {
    history.back();
  }
}
