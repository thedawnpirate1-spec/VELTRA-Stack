import { ErrorHandler, Injectable, inject } from '@angular/core';
import { serverMessage } from '../i18n/language';
import { ToastService } from './toast.service';

/**
 * Global error handler capturing uncaught exceptions and notifying users via Toast notifications.
 */
@Injectable({
  providedIn: 'root',
})
export class GlobalErrorHandler implements ErrorHandler {
  private toastService = inject(ToastService);

  /**
   * Logs an uncaught error and shows a user-friendly toast notification for it.
   *
   * @param error The uncaught error, of unknown shape.
   */
  handleError(error: unknown): void {
    console.error('Unhandled Application Error:', error);
    this.toastService.showError(
      serverMessage(error, 'An unexpected error occurred. Please try again.'),
    );
  }
}
