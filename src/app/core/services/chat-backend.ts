import { api } from './api';

export interface ChatMessage {
  id: number;
  author: string;
  own: boolean;
  text: string;
  created_at: string;
  deleted?: boolean;
  /** Only own messages have one. It recognizes a message whose answer got lost. */
  request_id?: string;
}

export interface Conversation {
  id: string;
  kind: 'team' | 'direct';
  team: string;
  team_name: string;
  name: string;
  size: number;
  can_write: boolean;
  can_moderate: boolean;
  unread: number;
  last: ChatMessage | null;
}

/** Somebody from an own team. `conversation` is `null` until the first direct chat. */
export interface ChatPerson {
  membership: number;
  name: string;
  team: string;
  team_name: string;
  conversation: string | null;
}

export interface ChatList {
  conversations: Conversation[];
  people: ChatPerson[];
}

export interface ChatPage {
  /** Rises with every new or deleted message. */
  revision: number;
  /** Changes when a deleted account took its messages along. */
  epoch: number;
  can_write: boolean;
  results?: ChatMessage[];
  deleted?: number[];
  previous_before?: number | null;
  /** Too much has changed. Load the newest messages again. */
  reset?: boolean;
}

/** Where the chats live: on the server, or only in this tab for guests. */
export interface ChatBackend {
  /** Whether others can write, so it makes sense to ask for new messages. */
  readonly isShared: boolean;
  list(): Promise<ChatList>;
  messages(chat: string, query?: string): Promise<ChatPage>;
  send(chat: string, text: string, requestId: string): Promise<ChatMessage>;
  remove(chat: string, message: number): Promise<void>;
  markRead(chat: string, message: number): Promise<void>;
  openDirect(person: ChatPerson): Promise<string>;
}

export const serverChats: ChatBackend = {
  isShared: true,
  list: () => api<ChatList>('chats/'),
  messages: (chat, query = '') => api<ChatPage>(`chats/${chat}/messages/${query}`),
  send: (chat, text, requestId) =>
    api<ChatMessage>(`chats/${chat}/messages/`, 'POST', { text, request_id: requestId }),
  remove: (chat, message) => api(`chats/${chat}/messages/${message}/`, 'DELETE'),
  markRead: (chat, message) => api(`chats/${chat}/read/`, 'POST', { last_read: message }),
  openDirect: async ({ team, membership }) =>
    (await api<{ id: string }>('chats/direct/', 'POST', { team, membership })).id,
};
