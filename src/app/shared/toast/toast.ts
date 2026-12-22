import { Component, inject } from '@angular/core';
import { t } from '../../core/i18n/language';
import { ToastService } from '../../core/services/toast.service';

/**
 * Global Toast Component presenting non-intrusive alert popups.
 */
@Component({
  selector: 'app-toast',
  standalone: true,
  templateUrl: './toast.html',
  styleUrl: './toast.scss',
})
export class Toast {
  protected readonly t = t;
  toastService = inject(ToastService);
}
