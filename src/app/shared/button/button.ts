import { Component, input } from '@angular/core';

export type ButtonVariant = 'primary' | 'secondary' | 'danger';

/** Shared look for buttons and links that act like one: `<button appButton="secondary">`. */
@Component({
  selector: 'button[appButton], a[appButton]',
  template: '<ng-content />',
  styleUrl: './button.scss',
  host: { '[attr.data-variant]': 'appButton() || "primary"' },
})
export class Button {
  readonly appButton = input<ButtonVariant | ''>('');
}
