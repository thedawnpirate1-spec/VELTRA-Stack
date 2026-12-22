import { effect, inject, Injectable, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router, RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { APP_NAME } from './core/brand';
import { t, Text } from './core/i18n/language';

/** Route titles are text keys, so the header and the browser tab can translate them. */
@Injectable()
export class PageTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly key = signal<Text | undefined>(undefined);

  constructor() {
    super();
    effect(() => {
      const key = this.key();
      this.title.setTitle(key ? `${t(key)} · ${APP_NAME}` : APP_NAME);
    });
  }

  override updateTitle(snapshot: RouterStateSnapshot) {
    this.key.set(this.buildTitle(snapshot) as Text | undefined);
  }
}

export function currentPageTitle(router: Router): Text | undefined {
  let route = router.routerState.snapshot.root;
  while (route.firstChild) route = route.firstChild;
  return route.title as Text | undefined;
}
