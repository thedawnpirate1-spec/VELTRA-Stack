import { computed, inject, Injectable, signal } from '@angular/core';
import { ChatBackend, ChatList, ChatPerson, Conversation, serverChats } from './chat-backend';
import { ChatRoom } from './chat-room';
import { DemoChats } from './demo-chats';
import { Updates } from './updates';

/** All chats of the member, or sample chats for guests. */
@Injectable({ providedIn: 'root' })
export class Chats {
  private readonly updates = inject(Updates);
  private backend: ChatBackend = serverChats;
  private request = 0;
  private readonly rooms = new Map<string, ChatRoom>();
  private readonly list = signal<ChatList | null>(null);

  /** The operator can switch off chats between real accounts. Guests always have the samples. */
  readonly isEnabled = signal(false);
  readonly isDemo = signal(false);
  readonly state = signal<'loading' | 'ready' | 'failed'>('loading');

  /** The latest activity comes first. */
  readonly conversations = computed(() => {
    const activity = (chat: Conversation) => chat.last?.created_at ?? '';
    return [...(this.list()?.conversations ?? [])].sort((a, b) =>
      activity(b).localeCompare(activity(a)),
    );
  });
  /** Teammates without a direct chat so far. */
  readonly newPeople = computed(() =>
    (this.list()?.people ?? []).filter((person) => !person.conversation),
  );
  readonly unread = computed(() =>
    this.conversations().reduce((sum, chat) => sum + chat.unread, 0),
  );

  start(isMember: boolean, isEnabled: boolean) {
    this.stop();
    this.backend = isMember ? serverChats : new DemoChats();
    this.isDemo.set(!isMember);
    this.isEnabled.set(isEnabled || !isMember);
  }

  /** Forgets all chats and drafts, so the next account never sees them. */
  stop() {
    this.request++;
    for (const room of this.rooms.values()) room.close();
    this.rooms.clear();
    this.list.set(null);
    this.state.set('loading');
    this.isEnabled.set(false);
  }

  async load() {
    if (!this.isEnabled()) return;
    const request = ++this.request;
    try {
      const list = await this.backend.list();
      if (request !== this.request) return;
      this.list.set(list);
      this.state.set('ready');
    } catch {
      if (request === this.request && !this.list()) this.state.set('failed');
    }
  }

  room(id: string): ChatRoom {
    let room = this.rooms.get(id);
    if (!room) {
      room = new ChatRoom(id, this.backend, () => this.updates.announce());
      this.rooms.set(id, room);
    }
    return room;
  }

  /** Finds or starts the direct chat and returns its id. */
  async openDirect(person: ChatPerson): Promise<string> {
    const id = await this.backend.openDirect(person);
    this.updates.announce();
    return id;
  }
}
