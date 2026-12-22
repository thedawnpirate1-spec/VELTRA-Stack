import { Component, Directive, inject, input } from '@angular/core';
import { t, Text } from '../../core/i18n/language';

let nextFieldId = 0;

/** Label, control and error message of one form field, connected for screen readers. */
@Component({
  selector: 'app-field',
  template: `
    <label class="label" [for]="controlId">
      {{ t(label()) }}
      @if (required()) {
        <span class="required" aria-hidden="true">*</span>
      }
    </label>
    <div class="control"><ng-content /></div>
    <p class="error" [id]="errorId" aria-live="polite">
      @if (error(); as text) {
        {{ t(text) }}
      }
    </p>
  `,
  styleUrl: './field.scss',
})
export class Field {
  private readonly id = `field-${nextFieldId++}`;
  readonly controlId = `${this.id}-control`;
  readonly errorId = `${this.id}-error`;

  protected readonly t = t;
  readonly label = input.required<Text>();
  readonly error = input<Text | ''>('');
  readonly required = input(false);
}

/** Marks the input or textarea inside an `app-field`. Its look lives in styles/_forms.scss. */
@Directive({
  selector: '[appFieldControl]',
  host: {
    class: 'field-control',
    '[id]': 'field.controlId',
    '[attr.aria-invalid]': 'field.error() ? true : null',
    '[attr.aria-describedby]': 'field.error() ? field.errorId : null',
    '[attr.aria-required]': 'field.required() || null',
  },
})
export class FieldControl {
  protected readonly field = inject(Field);
}
