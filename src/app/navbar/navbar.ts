import {
  afterRenderEffect,
  Component,
  computed,
  effect,
  ElementRef,
  HostListener,
  inject,
  untracked,
} from '@angular/core';
import {
  IsActiveMatchOptions,
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
} from '@angular/router';
import { filter } from 'rxjs';
import { formatShortDay, t, Text } from '../core/i18n/language';
import { api } from '../core/services/api';
import { AuthService } from '../core/services/auth-service';
import { ChatPerson, Conversation } from '../core/services/chat-backend';
import { Chats } from '../core/services/chats';
import { News } from '../core/services/news';
import { drawerOpen, sidebarCollapsed, toggleSidebar } from '../core/services/shell';
import { ToastService } from '../core/services/toast.service';
import { Updates } from '../core/services/updates';
import {
  activeBoard,
  activeName,
  catalog,
  openBoard,
  openProjects,
  Project,
  updateBoard,
  watchCatalogOwner,
} from '../core/services/workspace';
import { Avatar } from '../shared/avatar/avatar';
import { Icon, IconName } from '../shared/icon/icon';
import { Logo } from '../shared/logo/logo';
import { UnreadCount } from '../shared/unread-count/unread-count';

interface MainLink {
  path: string;
  icon: IconName;
  label: Text;
  /** Short name for the bar on phones. Pages without one are only in the sidebar. */
  short?: Text;
}

interface ChatGroup {
  title: Text;
  chats: Conversation[];
  people: ChatPerson[];
}

/** The sidebar shows the latest ones. All others are on the messages page. */
const VISIBLE_DIRECT = 8;

const MAIN_LINKS: MainLink[] = [
  { path: '/summary', icon: 'summary', label: 'Overview', short: 'Start' },
  { path: '/today', icon: 'today', label: 'Today', short: 'Today' },
  { path: '/board', icon: 'board', label: 'Board', short: 'Board' },
  { path: '/news', icon: 'news', label: 'Updates', short: 'News' },
  { path: '/messages', icon: 'chat', label: 'Messages', short: 'Chats' },
  { path: '/contacts', icon: 'contacts', label: 'Contacts' },
];

/** Sidebar with pages, projects and chats. On phones it is a drawer plus a bottom bar. */
@Component({
  selector: 'app-navbar',
  imports: [Avatar, Icon, Logo, RouterLink, RouterLinkActive, UnreadCount],
  templateUrl: './navbar.html',
  styleUrl: './navbar.scss',
})
export class Navbar {
  protected readonly auth = inject(AuthService);
  private readonly updates = inject(Updates);
  private readonly news = inject(News);
  protected readonly chats = inject(Chats);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly t = t;
  protected readonly formatShortDay = formatShortDay;
  protected readonly links = computed(() =>
    MAIN_LINKS.filter(({ path }) => path !== '/messages' || this.chats.isEnabled()),
  );
  protected readonly unread = computed<Record<string, number>>(() => ({
    '/news': this.news.unread(),
    '/messages': this.chats.unread(),
  }));
  /** Team chats, then direct chats with the latest first and teammates without one at the end. */
  protected readonly chatGroups = computed(() => {
    const chats = this.chats.conversations();
    const direct = chats.filter(({ kind }) => kind === 'direct').slice(0, VISIBLE_DIRECT);
    const people = this.chats.newPeople().slice(0, VISIBLE_DIRECT - direct.length);
    const groups: ChatGroup[] = [
      { title: 'Team chat', chats: chats.filter(({ kind }) => kind === 'team'), people: [] },
      { title: 'Direct messages', chats: direct, people },
    ];
    return groups.filter((group) => group.chats.length || group.people.length);
  });
  /** Only the open chat is marked, not every link to the messages page. */
  protected readonly exactChat: IsActiveMatchOptions = {
    paths: 'exact',
    queryParams: 'exact',
    fragment: 'ignored',
    matrixParams: 'ignored',
  };
  protected readonly drawerOpen = drawerOpen;
  protected readonly collapsed = sidebarCollapsed;
  protected readonly toggleSidebar = toggleSidebar;
  protected readonly activeBoard = activeBoard;
  protected readonly openBoard = openBoard;

  protected readonly workspaceName = computed(() => activeName() || t('Private board'));

  protected readonly projects = openProjects;

  constructor() {
    this.moveFocusWithDrawer();
    this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe(() => drawerOpen.set(false));

    this.connectNewsAndChats();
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

  /** The sidebar is there on every page after the login, so it starts and ends these services. */
  private connectNewsAndChats() {
    effect((onCleanup) => {
      if (!this.auth.isLoggedIn()) return;
      const isMember = this.auth.member();
      const chatEnabled = this.auth.chatEnabled();
      untracked(() => {
        this.news.start(isMember);
        this.chats.start(isMember, chatEnabled);
        if (isMember) this.updates.start();
      });
      onCleanup(() => {
        this.updates.stop();
        this.news.stop();
        this.chats.stop();
      });
    });
    effect(() => {
      this.updates.changes();
      if (this.chats.isEnabled()) untracked(() => void this.chats.load());
    });
  }

  @HostListener('window:focus')
  protected onReturn() {
    void this.updates.refresh();
  }

  protected async startChat(person: ChatPerson) {
    try {
      const chat = await this.chats.openDirect(person);
      await this.router.navigate(['/messages'], { queryParams: { chat } });
    } catch {
      this.toast.showError('Could not open the chat. Please try again.');
    }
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
