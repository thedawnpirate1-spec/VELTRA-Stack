import { Icon } from '../shared/icon/icon';
import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Static legal notice (Impressum) page. */
@Component({
  selector: 'app-legal-notice',
  imports: [Icon, RouterLink],
  templateUrl: './legal-notice.html',
  styleUrl: './legal-notice.scss',
})
export class LegalNotice {}
