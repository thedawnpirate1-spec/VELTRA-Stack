import { Component, input } from '@angular/core';
import { APP_NAME } from '../../core/brand';

/** Name and mark of the product. The moon is a placeholder until the final brand is chosen. */
@Component({
  selector: 'app-logo',
  template: `
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="13" fill="#d7efff" />
      <path d="M4 21q6-7 12-2t12-3a13 13 0 0 1-24 5z" fill="#474e94" />
      <path d="M6 24.3q6-4 11-1t9-2a13 13 0 0 1-20 3z" fill="#1a2149" />
    </svg>
    <span class="name" [class.hidden]="markOnly()">{{ name }}</span>
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }

    svg {
      flex: none;
      width: 30px;
      height: 30px;
    }

    .name {
      font: 600 clamp(18px, 1.55vw, 22px) / 1.1 var(--font-heading);
      letter-spacing: -0.03em;
      white-space: nowrap;
      color: var(--color-text);
    }

    .hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
  `,
})
export class Logo {
  readonly markOnly = input(false);
  protected readonly name = APP_NAME;
}
