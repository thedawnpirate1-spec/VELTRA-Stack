import { CdkListbox, CdkOption, ListboxValueChangeEvent } from '@angular/cdk/listbox';
import { NgTemplateOutlet } from '@angular/common';
import {
  afterRenderEffect,
  Component,
  computed,
  contentChild,
  ElementRef,
  input,
  model,
  signal,
  TemplateRef,
  untracked,
  viewChild,
} from '@angular/core';
import { t, Text } from '../../core/i18n/language';
import { ClickOutsideDirective } from '../click-outside.directive';
import { Icon } from '../icon/icon';

export interface SelectOption {
  value: string;
  label: string;
  /** Extra words the search should find, such as an email address. */
  keywords?: string;
}

let nextSelectId = 0;

/**
 * Dropdown list for one or several values, fully usable with the keyboard: arrow keys move,
 * Enter and Space choose, Escape closes. An `<ng-template let-option>` can replace the label.
 */
@Component({
  selector: 'app-select-list',
  imports: [CdkListbox, CdkOption, ClickOutsideDirective, Icon, NgTemplateOutlet],
  templateUrl: './select-list.html',
  styleUrl: './select-list.scss',
})
export class SelectList {
  protected readonly t = t;
  protected readonly id = `select-list-${nextSelectId++}`;

  readonly label = input.required<Text>();
  readonly placeholder = input.required<Text>();
  readonly options = input.required<readonly SelectOption[]>();
  readonly multiple = input(false);
  readonly searchable = input(false);
  readonly emptyText = input<Text>('No matches found');
  readonly invalid = input(false);
  readonly describedBy = input<string | null>(null);

  readonly selected = model<string[]>([]);
  readonly isOpen = model(false);

  protected readonly searchTerm = signal('');
  protected readonly optionTemplate = contentChild(TemplateRef);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly search = viewChild<ElementRef<HTMLInputElement>>('search');
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly listbox = viewChild(CdkListbox);

  /** Options hidden by the search stay in the list, so their selection is never lost. */
  protected readonly visibleValues = computed(() => {
    const term = this.searchTerm().trim().toLowerCase();
    return new Set(
      this.options()
        .filter(({ label, keywords = '' }) => `${label} ${keywords}`.toLowerCase().includes(term))
        .map(({ value }) => value),
    );
  });

  /** Selected values that exist as options, the listbox accepts no others. */
  protected readonly knownSelection = computed(() =>
    this.options()
      .map(({ value }) => value)
      .filter((value) => this.selected().includes(value)),
  );

  protected readonly summary = computed(() => {
    const labels = this.options()
      .filter(({ value }) => this.selected().includes(value))
      .map(({ label }) => label);
    return labels.join(', ') || t(this.placeholder());
  });

  constructor() {
    afterRenderEffect(() => {
      if (this.isOpen()) untracked(() => this.focusPanel());
    });
  }

  protected toggle() {
    this.searchTerm.set('');
    this.isOpen.update((open) => !open);
  }

  /** Closes the list and puts the focus back, so keyboard users keep their place. */
  /** Escape closes an open list first. Only the next Escape reaches the dialog around it. */
  protected onEscape(event: Event): void {
    if (!this.isOpen()) return;
    event.stopPropagation();
    this.closeToTrigger();
  }

  protected closeToTrigger() {
    this.isOpen.set(false);
    this.trigger().nativeElement.focus();
  }

  protected focusList(event: Event) {
    event.preventDefault();
    this.listbox()?.focus();
  }

  protected onValueChange({ value }: ListboxValueChangeEvent<string>) {
    if (this.multiple()) {
      const known = this.knownSelection();
      const unknown = this.selected().filter((item) => !known.includes(item));
      this.selected.set([...unknown, ...value]);
      return;
    }
    // Picking the chosen value again would clear it, so that only closes the list.
    if (value.length) this.selected.set([...value]);
    this.closeToTrigger();
  }

  /** Closes the list when the focus moves on to something else, for example with Tab. */
  protected onFocusOut(event: FocusEvent) {
    const next = event.relatedTarget as Node | null;
    if (next && !(event.currentTarget as Node).contains(next)) this.isOpen.set(false);
  }

  private focusPanel() {
    const search = this.search();
    if (search) search.nativeElement.focus();
    else this.listbox()?.focus();
    this.panel()?.nativeElement.scrollIntoView({ block: 'nearest' });
  }
}
