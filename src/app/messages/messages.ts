import { Component, computed, effect, HostListener, inject, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { t } from '../core/i18n/language';
import { ChatPerson } from '../core/services/chat-backend';
import { Chats } from '../core/services/chats';
import { ToastService } from '../core/services/toast.service';
import { Updates } from '../core/services/updates';
import { Avatar } from '../shared/avatar/avatar';
import { Button } from '../shared/button/button';
import { UnreadCount } from '../shared/unread-count/unread-count';
import { ChatHistory } from './chat-history';

/** All chats in a row, below them the open one. The address holds the open chat. */
@Component({
  selector: 'app-messages',
  imports: [Avatar, Button, ChatHistory, RouterLink, UnreadCount],
  templateUrl: './messages.html',
  styleUrl: './messages.scss',
})
export class Messages {
  protected readonly chats = inject(Chats);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  protected readonly t = t;

  private readonly chatId = toSignal(
    this.route.queryParamMap.pipe(map((params) => params.get('chat'))),
    { requireSync: true },
  );
  protected readonly room = computed(() => {
    const id = this.chatId();
    return id && this.chats.isEnabled() ? this.chats.room(id) : null;
  });
  protected readonly chat = computed(() =>
    this.chats.conversations().find(({ id }) => id === this.chatId()),
  );

  constructor() {
    // The list can be a minute old, so ask right away when the page opens.
    void inject(Updates).refresh();
    effect((onCleanup) => {
      const room = this.room();
      if (!room) return;
      untracked(() => room.open());
      onCleanup(() => room.close());
    });
    effect(() => {
      const chats = this.chats.conversations();
      if (this.chatId() || !chats.length) return;
      const next = chats.find(({ unread }) => unread) ?? chats[0];
      untracked(() => this.show(next.id, true));
    });
  }

  @HostListener('window:focus')
  @HostListener('document:visibilitychange')
  protected onReturn() {
    this.room()?.wake();
  }

  protected firstName(name: string): string {
    return name.split(' ')[0];
  }

  protected show(chat: string, replaceUrl = false) {
    void this.router.navigate([], { queryParams: { chat }, replaceUrl });
  }

  protected async start(person: ChatPerson) {
    try {
      this.show(await this.chats.openDirect(person));
    } catch {
      this.toast.showError('Could not open the chat. Please try again.');
    }
  }
}
