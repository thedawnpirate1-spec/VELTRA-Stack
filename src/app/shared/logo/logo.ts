import { Component, input } from '@angular/core';
import { APP_NAME } from '../../core/brand';

const [FAMILY, PRODUCT] = APP_NAME.split(' ');

/** Name and mark of the product. The V is a solid arm and a stack of task cards; public/favicon.svg shows the same mark. */
@Component({
  selector: 'app-logo',
  template: `
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <polygon fill="#e4ebff" points="1,4.5 6.8,4.5 19.23,27.5 13.43,27.5" />
      <polygon fill="#94adff" points="23.7,4.5 31.2,4.5 27.8,10.8 20.3,10.8" />
      <polygon fill="#94adff" points="19.38,12.5 26.88,12.5 23.47,18.8 15.97,18.8" />
      <polygon fill="#5f76dc" points="16.85,20.5 22.55,20.5 19.7,25.78" />
    </svg>
    <span class="name" [class.hidden]="markOnly()"
      >{{ family }} <span class="product">{{ product }}</span></span
    >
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
      font: 700 clamp(16px, 1.25vw, 21px) / 1.1 var(--font-family);
      letter-spacing: -0.01em;
      white-space: nowrap;
      color: var(--color-text);
    }

    .product {
      font-weight: 450;
      color: var(--color-accent);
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
  protected readonly family = FAMILY;
  protected readonly product = PRODUCT;
}
