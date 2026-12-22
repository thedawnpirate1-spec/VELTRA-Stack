import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DocumentPage } from '../shared/document-page/document-page';
import { APP_NAME } from '../core/brand';

/** Static legal text. A German version needs its own review before it goes in here. */
@Component({
  selector: 'app-legal-notice',
  imports: [DocumentPage, RouterLink],
  templateUrl: './legal-notice.html',
})
export class LegalNotice {
  protected readonly name = APP_NAME;
}
