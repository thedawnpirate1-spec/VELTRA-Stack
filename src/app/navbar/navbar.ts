import {
  afterRenderEffect,
  Component,
  computed,
  effect,
  ElementRef,
  HostListener,
  inject,
} from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter } from 'rxjs';
import { formatShortDay, t, Text } from '../core/i18n/language';
import { api } from '../core/services/api';
import { AuthService } from '../core/services/auth-service';
import { Mentions } from '../core/services/mentions';
import { drawerOpen, sidebarCollapsed, toggleSidebar } from '../core/services/shell';
import {
  activeBoard,
  activeName,
  catalog,
  openBoard,
  Project,
  updateBoard,
  watchCatalogOwner,
} from '../core/services/workspace';
import { Icon, IconName } from '../shared/icon/icon';
import { Logo } from '../shared/logo/logo';

interface MainLink {
  path: string;
  icon: IconName;
  label: Text;
}

const MAIN_LINKS: MainLink[] = [
  { path: '/summary', icon: 'summary', label: 'Overview' },
  { path: '/today', icon: 'today', label: 'Today' },
  { path: '/board', icon: 'board', label: 'Board' },
  { path: '/contacts', icon: 'contacts', label: 'Contacts' },
];

/** Sidebar with pages, projects and boards. On phones it is a drawer plus a bottom bar. */
@Component({
  selector: 'app-navbar',
  imports: [Icon, Logo, RouterLink, RouterLinkActive],
  templateUrl: './navbar.html',
  styleUrl: './navbar.scss',
})
export class Navbar {
  protected readonly auth = inject(AuthService);
  protected readonly mentions = inject(Mentions);
  protected readonly t = t;
  protected readonly formatShortDay = formatShortDay;
  protected readonly links = MAIN_LINKS;
  protected readonly drawerOpen = drawerOpen;
  protected readonly collapsed = sidebarCollapsed;
  protected readonly toggleSidebar = toggleSidebar;
  protected readonly activeBoard = activeBoard;
  protected readonly openBoard = openBoard;

  protected readonly workspaceName = computed(() => activeName() || t('Private board'));

  protected readonly projects = computed(() =>
    (catalog() ?? [])
      .filter((project) => !project.archived)
      .sort((a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999'))
      .map((project) => ({
        project,
        boards: project.boards.filter((board) => !board.archived),
      })),
  );

  constructor() {
    this.moveFocusWithDrawer();
    inject(Router)
      .events.pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe(() => drawerOpen.set(false));

    effect(() => {
      if (this.auth.member() && catalog() === null) void this.loadProjects();
    });
  }

  @HostListener('document:keydown.escape')
  protected closeDrawer() {
    drawerOpen.set(false);
  }

  /** Rendering comes first, because the page behind an open drawer cannot take the focus. */
  private moveFocusWithDrawer() {
    const sidebar: HTMLElement = inject(ElementRef).nativeElement;
    let wasOpen = false;
    afterRenderEffect(() => {
      const isOpen = drawerOpen();
      if (isOpen === wasOpen) return;
      wasOpen = isOpen;
      if (isOpen) sidebar.querySelector<HTMLElement>('.brand button')?.focus();
      else document.getElementById('sidebar-toggle')?.focus();
    });
  }

  protected openMentions() {
    drawerOpen.set(false);
    this.mentions.open();
  }

  private async loadProjects() {
    const isSameOwner = watchCatalogOwner();
    try {
      const projects = await api<Project[]>('projects/');
      if (isSameOwner()) updateBoard(projects);
    } catch {
      // The page itself reports connection problems. The list stays empty until the next reload.
    }
  }
}
