import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { t } from '../../core/i18n/language';
import { LanguageSwitch } from '../language-switch/language-switch';
import { Logo } from '../logo/logo';
import { MoonScene } from '../moon-scene/moon-scene';

/** Frame of all pages without a session: night scene, name, card in the middle and legal links. */
@Component({
  selector: 'app-auth-frame',
  imports: [LanguageSwitch, Logo, MoonScene, RouterLink],
  template: `
    <app-moon-scene class="scene" />
    <header>
      <app-logo />
      <app-language-switch />
    </header>
    <main><ng-content /></main>
    <footer>
      <a routerLink="/help">{{ t('Help') }}</a>
      <a routerLink="/privacy-policy">{{ t('Privacy Policy') }}</a>
      <a routerLink="/legal-notice">{{ t('Legal notice') }}</a>
    </footer>
  `,
  styleUrl: './auth-frame.scss',
})
export class AuthFrame {
  protected readonly t = t;
}
