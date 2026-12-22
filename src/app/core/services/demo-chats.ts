import { ChatBackend, ChatMessage, Conversation } from './chat-backend';

const TEAM = 'Team Nordlicht';
const MINUTES_BETWEEN = 4;

/** Name, minutes since the last message, unread messages, then the lines. Every second line is by the guest. */
const DIRECT: [string, number, number, string[]][] = [
  [
    'Mia Keller',
    8,
    1,
    [
      'Wie findest du die neue Startseite?',
      'Die Typografie passt schon richtig gut.',
      'Super! Schau dir noch die mobile Navigation an.',
    ],
  ],
  [
    'Jonas Weber',
    23,
    1,
    [
      'Ich habe das neue App-Icon hochgeladen.',
      'Sieht gut aus!',
      'Sollen wir die Farben heute festlegen?',
    ],
  ],
  ['Nora Stein', 60, 0, ['Der Entwurf für den Newsletter ist fertig.']],
  ['Lina Koch', 95, 0, ['Die Freigabe für die Bilder ist da.']],
  ['Alex Wolf', 140, 0, ['Können wir den Zeitplan durchgehen?']],
  ['Sam Berger', 180, 0, ['Das Board ist bereit.']],
];

const TEAM_LINES: [string, string][] = [
  ['Mia Keller', 'Moin zusammen! Die Startseite ist im Board unter Feedback offen.'],
  ['Jonas Weber', 'Schaue ich mir gleich an.'],
  ['Nora Stein', 'Der Newsletter-Text ist auch fertig.'],
  ['Mia Keller', 'Super, dann können wir heute noch alles abnehmen.'],
];

interface DemoChat extends Omit<Conversation, 'last'> {
  messages: ChatMessage[];
}

/** Sample chats for guests. Nothing leaves the tab, and a reload brings the samples back. */
export class DemoChats implements ChatBackend {
  readonly isShared = false;
  private lastId = 0;
  private readonly chats: DemoChat[] = [
    this.create('team', TEAM, DIRECT.length + 1, 2, TEAM_LINES, 6),
    ...DIRECT.map(([name, minutes, unread, lines]) =>
      this.create(
        'direct',
        name,
        2,
        unread,
        lines.map((text, index): [string, string] => [index % 2 ? '' : name, text]),
        minutes,
      ),
    ),
  ];

  /** Lines without an author are by the guest. */
  private create(
    kind: Conversation['kind'],
    name: string,
    size: number,
    unread: number,
    lines: [string, string][],
    minutes: number,
  ): DemoChat {
    const messages = lines.map(([author, text], index) =>
      this.write(author, text, minutes + (lines.length - 1 - index) * MINUTES_BETWEEN),
    );
    return {
      id: 'demo-' + name.toLowerCase().replaceAll(' ', '-'),
      kind,
      name,
      size,
      unread,
      messages,
      team: 'demo',
      team_name: TEAM,
      can_write: true,
      can_moderate: false,
    };
  }

  private write(author: string, text: string, minutesAgo = 0): ChatMessage {
    const created_at = new Date(Date.now() - minutesAgo * 60_000).toISOString();
    return { id: ++this.lastId, author, own: !author, text, created_at };
  }

  private find(id: string): DemoChat {
    const chat = this.chats.find((item) => item.id === id);
    if (!chat) throw Object.assign(new Error('Unknown sample chat'), { status: 404 });
    return chat;
  }

  async list() {
    const conversations = this.chats.map(({ messages, ...chat }) => ({
      ...chat,
      last: messages.at(-1) ?? null,
    }));
    return { conversations, people: [] };
  }

  async messages(id: string) {
    const results = [...this.find(id).messages];
    return { revision: 0, epoch: 0, can_write: true, results, previous_before: null };
  }

  async send(id: string, text: string) {
    const message = this.write('', text);
    this.find(id).messages.push(message);
    return message;
  }

  async remove(id: string, message: number) {
    const chat = this.find(id);
    chat.messages = chat.messages.filter((item) => item.id !== message);
  }

  async markRead(id: string) {
    this.find(id).unread = 0;
  }

  async openDirect(): Promise<string> {
    throw new Error('Guests already have a chat with everybody');
  }
}
