import { Component } from '@angular/core';

/** Raised panel. As a link the whole card is clickable: `<a appCard routerLink="/board">`. */
@Component({
  selector: '[appCard]',
  template: '<ng-content />',
  styleUrl: './card.scss',
})
export class Card {}
