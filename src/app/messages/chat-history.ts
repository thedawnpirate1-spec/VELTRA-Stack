import {
  afterRenderEffect,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { formatDateTime, formatMoment, t } from '../core/i18n/language';
import { ChatMessage } from '../core/services/chat-backend';
import { ChatRoom } from '../core/services/chat-room';
import { Avatar } from '../shared/avatar/avatar';
import { Button } from '../shared/button/button';
import { Icon } from '../shared/icon/icon';

/** How far from the end still counts as reading the newest messages. */
const END_TOLERANCE = 40;

/** Messages of one chat with the field for a new one. */
@Component({
  selector: 'app-chat-history',
  imports: [Avatar, Button, Icon],
  templateUrl: './chat-history.html',
  styleUrl: './chat-history.scss',
})
export class ChatHistory {
  readonly room = input.required<ChatRoom>();
  readonly isTeam = input(false);
  /** Owners and admins may delete every message in the team chat. */
  readonly canModerate = input(false);

  protected readonly t = t;
  protected readonly formatMoment = formatMoment;
  protected readonly formatDateTime = formatDateTime;
  private readonly log = viewChild<ElementRef<HTMLElement>>('log');
  private readonly editor = viewChild<ElementRef<HTMLTextAreaElement>>('editor');
  private isAtEnd = true;
  private distanceToEnd = 0;

  constructor() {
    this.keepReadingPosition();
    this.keepEndVisibleOnResize();
  }

  /**
   * New messages only scroll the view when it was already at the end or the message is an own one.
   * Earlier messages are added above, so the distance to the end has to stay the same.
   */
  private keepReadingPosition() {
    let shownRoom: ChatRoom | null = null;
    let first: number | undefined;
    let last: ChatMessage | undefined;
    afterRenderEffect(() => {
      const room = this.room();
      const rows = room.rows();
      const log = this.log()?.nativeElement;
      if (!log) return;
      const newest = rows.at(-1);
      const isOwnNew = !!newest?.own && newest.id !== last?.id;
      const hasEarlier = first !== undefined && !!rows.length && rows[0].id < first;
      if (room !== shownRoom || isOwnNew || this.isAtEnd) log.scrollTop = log.scrollHeight;
      else if (hasEarlier) log.scrollTop = log.scrollHeight - this.distanceToEnd;
      shownRoom = room;
      first = rows[0]?.id;
      last = newest;
      this.rememberPosition();
    });
  }

  /** The keyboard of a phone makes the history smaller, and the last message should stay in view. */
  private keepEndVisibleOnResize() {
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      const log = this.log()?.nativeElement;
      if (log && this.isAtEnd) log.scrollTop = log.scrollHeight;
    });
    observer.observe(inject<ElementRef<HTMLElement>>(ElementRef).nativeElement);
    inject(DestroyRef).onDestroy(() => observer.disconnect());
  }

  protected rememberPosition() {
    const log = this.log()?.nativeElement;
    if (!log) return;
    this.distanceToEnd = log.scrollHeight - log.scrollTop;
    this.isAtEnd = this.distanceToEnd - log.clientHeight < END_TOLERANCE;
  }

  protected canDelete(message: ChatMessage): boolean {
    return message.own || this.canModerate();
  }

  protected remove(message: ChatMessage) {
    if (confirm(t('Delete this message for everybody?'))) void this.room().remove(message);
  }

  /** Enter sends, Shift + Enter adds a line. Enter also confirms a suggestion while composing text. */
  protected onEnter(event: Event) {
    const { shiftKey, isComposing } = event as KeyboardEvent;
    if (shiftKey || isComposing) return;
    event.preventDefault();
    this.send();
  }

  protected send() {
    this.editor()?.nativeElement.focus();
    void this.room().send();
  }
}
