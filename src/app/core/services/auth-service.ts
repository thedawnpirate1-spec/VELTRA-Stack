import { computed, inject, Injectable, signal } from '@angular/core';
import {
  clearCatalog,
  selectTeam,
  activeTeam,
  Team,
  activeBoard,
  Project,
  selectDemoBoard,
  updateBoard,
  handleSessionMessage,
} from './workspace';
import { api, onBoardLost } from './api';
import { TaskService } from './task.service';
import { ToastService } from './toast.service';
import { Updates } from './updates';
import { getInitials } from '../utils/contact-utils';
import { ContactService } from './contact.service';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private tasks = inject(TaskService);
  private contacts = inject(ContactService);
  private toast = inject(ToastService);
  private updates = inject(Updates);
  private name = signal<string | null>(null);
  readonly member = signal(false);
  /** Whether the operator allows chats between real accounts. */
  readonly chatEnabled = signal(false);
  readonly isLoggedIn = computed(() => this.name() !== null);
  readonly userName = computed(() => this.name() ?? 'Guest User');
  readonly userInitials = computed(() => getInitials(this.userName()));
  private checkingDemo = false;
  readonly ready = this.restore();
  private channel =
    typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('join-session');

  constructor() {
    onBoardLost(() => void this.checkDemo());
    if (this.channel) {
      this.channel.onmessage = (event) => handleSessionMessage(event.data, () => location.reload());
    }
  }

  async afterReset() {
    this.clearCaches();
    await this.restore();
  }

  private async restore() {
    try {
      const session = await this.fetchSession();
      if (!session.name) selectTeam();
      else if (!session.member) await this.openDemo();
      else if (activeTeam()) {
        const teams = await api<Team[]>('teams/');
        selectTeam(
          teams.find((team) => team.id === activeTeam()),
          true,
        );
      }
      if (session.member && activeBoard()) updateBoard(await api<Project[]>('projects/'));
      this.name.set(session.name);
      this.member.set(session.member);
    } catch {
      this.name.set(null);
    }
  }

  private async fetchSession() {
    const session = await api<{ name: string | null; member: boolean; chat_enabled: boolean }>(
      'auth/session/',
    );
    this.chatEnabled.set(session.chat_enabled);
    return session;
  }

  /** Guests have no team, but always a board of the sample projects. */
  private async openDemo() {
    selectTeam(undefined, true);
    if (selectDemoBoard(await api<Project[]>('projects/')))
      this.toast.show('The guest board was reset. Here are fresh sample tasks.', 'info', 6000);
  }

  /** The daily reset can remove the board under the hands of a guest. The reload opens a new one. */
  private async checkDemo() {
    if (!this.isLoggedIn() || this.member() || this.checkingDemo) return;
    this.checkingDemo = true;
    try {
      const boards = (await api<Project[]>('projects/')).flatMap((project) => project.boards);
      if (!boards.some((board) => board.id === activeBoard())) location.reload();
    } catch {
      // Without a connection the page itself reports the problem.
    } finally {
      this.checkingDemo = false;
    }
  }

  async login(email: string, password: string) {
    await this.startSession('login', { email, password });
  }

  async guestLogin() {
    await this.startSession('guest');
  }

  private async startSession(kind: string, body?: unknown) {
    await this.ready;
    await this.fetchSession();
    const session = await api<{ name: string }>(`auth/${kind}/`, 'POST', body);
    this.clearCaches();
    if (kind === 'guest') await this.openDemo();
    this.name.set(session.name);
    this.member.set(kind === 'login');
  }

  async signUp(email: string, name: string) {
    await api('auth/session/');
    await api('auth/signup/', 'POST', { email, name });
  }

  rename(name: string) {
    this.name.set(name);
  }
  async deleteAccount(password: string, confirmation: string) {
    await api('auth/delete/', 'POST', { password, confirmation });
    this.endSession();
  }

  async logout() {
    await api('auth/logout/', 'POST');
    this.endSession();
  }

  /** The reload also drops answers that are still on their way, so the next account starts empty. */
  private endSession() {
    this.clearCaches();
    this.name.set(null);
    location.replace(new URL('login', document.baseURI));
  }

  leftTeam(id: string) {
    this.channel?.postMessage(id);
    this.updates.announce();
    if (activeTeam() === id) {
      selectTeam();
      this.tasks.clearCache();
      this.contacts.clearCache();
    }
  }
  private clearCaches() {
    selectTeam();
    clearCatalog();
    this.channel?.postMessage('changed');
    this.member.set(false);
    this.tasks.clearCache();
    this.contacts.clearCache();
  }
}
