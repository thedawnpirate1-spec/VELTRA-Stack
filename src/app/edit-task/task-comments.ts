import {
  Component,
  ElementRef,
  HostListener,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { formatDateTime, t } from '../core/i18n/language';
import { Button } from '../shared/button/button';
import { CommentThread } from '../core/services/comment-thread';
import { activeTeam, Person, readOnly, ROLE_LABELS, unavailable } from '../core/services/workspace';

@Component({
  selector: 'app-task-comments',
  imports: [Button],
  templateUrl: './task-comments.html',
  styleUrl: './task-comments.scss',
})
export class TaskComments {
  protected readonly t = t;
  protected readonly formatDateTime = formatDateTime;
  protected readonly roleLabels = ROLE_LABELS;
  readonly commentId = input<number | null>(null);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly taskId = input.required<string>();
  readonly readOnly = readOnly;
  // The thread constructor also reads the active board signal, so a switch replaces all state.
  readonly thread = computed(() =>
    activeTeam() && !unavailable() ? new CommentThread(this.taskId(), this.commentId()) : null,
  );

  protected nameOf(person: Pick<Person, 'name'>) {
    return person.name || t('Team member');
  }

  closePicker(event: Event, thread: CommentThread, editor: HTMLTextAreaElement) {
    if (thread.options() === null) return;
    event.stopPropagation();
    thread.cancelPicker();
    editor.focus();
  }

  @HostListener('window:focus')
  onFocus() {
    void this.thread()?.checkAccess();
  }

  constructor() {
    let focused: CommentThread | null = null;
    afterRenderEffect(() => {
      const discussion = this.thread();
      if (!discussion?.loaded() || !this.commentId() || focused === discussion) return;
      focused = discussion;
      const article = this.host.nativeElement.querySelector<HTMLElement>(
        'article[aria-current="true"]',
      );
      article?.focus({ preventScroll: true });
      article?.scrollIntoView({ block: 'start' });
    });
    effect((onCleanup) => {
      const current = this.thread();
      if (!current) return;
      untracked(() => void current.load());
      const timer = window.setInterval(() => {
        if (!document.hidden) void current.checkAccess();
      }, 60000);
      onCleanup(() => {
        window.clearInterval(timer);
        current.dispose();
      });
    });
  }
}
