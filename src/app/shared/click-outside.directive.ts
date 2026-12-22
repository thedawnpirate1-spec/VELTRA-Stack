import { Directive, ElementRef, EventEmitter, HostListener, Output, inject } from '@angular/core';

/** Emits when a document click lands outside the host element, e.g. to close an open dropdown. */
@Directive({
  selector: '[appClickOutside]',
  standalone: true,
})
export class ClickOutsideDirective {
  private elementRef = inject(ElementRef<HTMLElement>);

  @Output() appClickOutside = new EventEmitter<MouseEvent>();

  /** Emits `appClickOutside` when the click target is outside the host element. */
  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent) {
    // The path is fixed at click time, so it also covers targets a re-render has removed since.
    if (!event.composedPath().includes(this.elementRef.nativeElement)) {
      this.appClickOutside.emit(event);
    }
  }
}
