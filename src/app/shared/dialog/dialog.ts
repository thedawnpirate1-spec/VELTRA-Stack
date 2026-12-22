import { CdkTrapFocus } from '@angular/cdk/a11y';
import { Directive, inject, OnDestroy, output } from '@angular/core';

/**
 * Behavior every modal dialog needs: it takes the focus, keeps it inside, gives it back when it
 * closes, and reacts to Escape. With several dialogs open, only the topmost one reacts.
 */
@Directive({
  selector: '[appDialog]',
  hostDirectives: [CdkTrapFocus],
  host: {
    role: 'dialog',
    'aria-modal': 'true',
    tabindex: '-1',
    '(document:keydown.escape)': 'onEscape()',
  },
})
export class Dialog implements OnDestroy {
  private static readonly open: Dialog[] = [];

  readonly dismissed = output<void>();

  constructor() {
    inject(CdkTrapFocus, { self: true }).autoCapture = true;
    Dialog.open.push(this);
  }

  ngOnDestroy() {
    Dialog.open.splice(Dialog.open.indexOf(this), 1);
  }

  protected onEscape() {
    if (Dialog.open.at(-1) === this) this.dismissed.emit();
  }
}
