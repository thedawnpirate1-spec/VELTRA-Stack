import { Icon } from '../shared/icon/icon';
import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Static privacy policy page. */
@Component({
  selector: 'app-privacy-policy',
  imports: [Icon, RouterLink],
  templateUrl: './privacy-policy.html',
  styleUrl: './privacy-policy.scss',
})
export class PrivacyPolicy {}
