import { Component, computed, ElementRef, HostListener, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map } from 'rxjs';
import { t } from '../core/i18n/language';
import { AuthService } from '../core/services/auth-service';
import { drawerOpen, toggleSidebar } from '../core/services/shell';
import { activeName, boardLabel, readOnly } from '../core/services/workspace';
import { currentPageTitle } from '../page-title';
import { Search } from '../search/search';
import { Button } from '../shared/button/button';
import { Icon } from '../shared/icon/icon';
import { LanguageSwitch } from '../shared/language-switch/language-switch';
import { Inbox } from './inbox';

/** Bar above every page: page title, current board, search, mentions and the profile menu. */
@Component({
  selector: 'app-header',
  imports: [Button, Icon, Inbox, LanguageSwitch, RouterLink, Search],
  templateUrl: './header.html',
  styleUrl: './header.scss',
})
export class Header {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly t = t;
  protected readonly readOnly = readOnly;
  protected readonly drawerOpen = drawerOpen;
  protected readonly toggleSidebar = toggleSidebar;
  protected readonly menuOpen = signal(false);
  protected readonly searchOpen = signal(false);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  protected readonly pageTitle = computed(() => {
    this.url();
    return currentPageTitle(this.router);
  });

  /** Board that is open in this tab, such as "Studio North · Website / Launch". */
  protected readonly boardName = computed(() => {
    const workspace = activeName() || t('Private board');
    return boardLabel() ? `${activeName() || t('Private')} · ${boardLabel()}` : workspace;
  });

  protected async logout() {
    this.menuOpen.set(false);
    await this.auth.logout();
    await this.router.navigateByUrl('/login');
  }

  @HostListener('document:keydown', ['$event'])
  protected onKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && this.menuOpen()) {
      this.menuOpen.set(false);
      this.host.nativeElement.querySelector<HTMLElement>('.profile-button')?.focus();
    }
    const isSearchShortcut = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k';
    const dialogIsOpen = !!document.querySelector('[aria-modal="true"], dialog[open]');
    if (isSearchShortcut && this.auth.isLoggedIn() && !dialogIsOpen && !drawerOpen()) {
      event.preventDefault();
      this.searchOpen.set(true);
    }
  }

  @HostListener('document:click', ['$event'])
  @HostListener('focusout', ['$event'])
  protected closeMenuFromOutside(event: Event) {
    const menu = this.host.nativeElement.querySelector('.profile');
    const target = event instanceof FocusEvent ? event.relatedTarget : event.target;
    if (target && !menu?.contains(target as Node)) this.menuOpen.set(false);
  }
}
