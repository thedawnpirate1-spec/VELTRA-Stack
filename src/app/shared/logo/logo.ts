import { Component } from '@angular/core';

/** The product logo. Name and image live here only, so a new brand changes one file. */
@Component({
  selector: 'app-logo',
  template: `<img src="Assets/icons/Join logo vector.svg" alt="Join" />`,
  styles: `
    :host {
      display: block;
    }

    img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
  `,
})
export class Logo {}
