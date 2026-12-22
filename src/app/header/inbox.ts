import {
  Component,
  effect,
  ElementRef,
  HostListener,
  inject,
  OnDestroy,
  OnInit,
  viewChild,
} from '@angular/core';
import { formatDateTime, t } from '../core/i18n/language';
import { Mentions } from '../core/services/mentions';
import { Button } from '../shared/button/button';
import { Icon } from '../shared/icon/icon';

/** Bell with the unread counter and the dialog listing all mentions. */
@Component({
  selector: 'app-inbox',
  imports: [Button, Icon],
  templateUrl: './inbox.html',
  styleUrl: './inbox.scss',
})
export class Inbox implements OnInit, OnDestroy {
  protected readonly t = t;
  protected readonly formatDateTime = formatDateTime;
  protected readonly mentions = inject(Mentions);
  private readonly panel = viewChild.required<ElementRef<HTMLDialogElement>>('panel');

  constructor() {
    effect(() => {
      const dialog = this.panel().nativeElement;
      if (this.mentions.opened() && !dialog.open) dialog.showModal();
    });
  }

  ngOnInit() {
    this.mentions.start();
  }

  ngOnDestroy() {
    this.mentions.stop();
  }

  @HostListener('window:focus')
  onFocus() {
    this.mentions.refreshIfIdle();
  }
}
