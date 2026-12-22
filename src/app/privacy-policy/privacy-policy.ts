import { Component } from '@angular/core';
import { DocumentPage } from '../shared/document-page/document-page';
import { APP_NAME } from '../core/brand';

/** Static legal text. A German version needs its own review before it goes in here. */
@Component({
  selector: 'app-privacy-policy',
  imports: [DocumentPage],
  templateUrl: './privacy-policy.html',
})
export class PrivacyPolicy {
  protected readonly name = APP_NAME;
}
