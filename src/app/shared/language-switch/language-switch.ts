import { Component } from '@angular/core';
import { language, Language, setLanguage, t } from '../../core/i18n/language';

@Component({
  selector: 'app-language-switch',
  template: `
    <div class="switch" role="group" [attr.aria-label]="t('Language')">
      @for (option of options; track option.value) {
        <button
          type="button"
          [lang]="option.value"
          [attr.aria-label]="option.name"
          [attr.aria-pressed]="language() === option.value"
          (click)="setLanguage(option.value)"
        >
          {{ option.short }}
        </button>
      }
    </div>
  `,
  styleUrl: './language-switch.scss',
})
export class LanguageSwitch {
  protected readonly t = t;
  protected readonly language = language;
  protected readonly setLanguage = setLanguage;
  protected readonly options: { value: Language; short: string; name: string }[] = [
    { value: 'de', short: 'DE', name: 'Deutsch' },
    { value: 'en', short: 'EN', name: 'English' },
  ];
}
