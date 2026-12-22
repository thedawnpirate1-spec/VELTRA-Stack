import { Logo } from '../shared/logo/logo';
import { Icon } from '../shared/icon/icon';
import { readOnly } from '../core/services/workspace';
import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../core/services/auth-service';

/** Side navigation with links to the main authenticated pages. */
@Component({
  selector: 'app-navbar',
  imports: [Logo, Icon, RouterLink, RouterLinkActive],
  templateUrl: './navbar.html',
  styleUrl: './navbar.scss',
})
export class Navbar {
  readonly readOnly = readOnly;
  authService = inject(AuthService);
}
