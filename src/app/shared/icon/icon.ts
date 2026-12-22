import { Component, computed, input } from '@angular/core';

/** Outline paths on a 24 x 24 grid. They inherit the text color of their surroundings. */
const ICON_PATHS = {
  add: 'M12 5v14M5 12h14',
  'add-contact':
    'M10 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M3 20c0-3.5 3-5.5 7-5.5s7 2 7 5.5M19 8v6M16 11h6',
  'add-task': 'M20 12v7a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h8M9 15l1-4 8-8 3 3-8 8z',
  'arrow-left': 'M20 12H4M10 6l-6 6 6 6',
  'arrow-right': 'M4 12h16M14 6l6 6-6 6',
  board: 'M4 4h16v16H4zM9.3 4v16M14.7 4v16',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  chat: 'M21 11a9 8 0 0 1-12 8l-6 2 2-5A9 8 0 1 1 21 11zM8 11h.01M12 11h.01M16 11h.01',
  check: 'M5 12.5l4.5 4.5L19 7',
  checkbox: 'M7 4h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z',
  'checkbox-checked':
    'M7 4h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM8 12.5l3 3 5-6',
  'chevron-down': 'M6 9l6 6 6-6',
  close: 'M6 6l12 12M18 6L6 18',
  contacts:
    'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2.5 20c0-3.3 2.8-5.5 6.5-5.5s6.5 2.2 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 6.3M18 15c2.2.7 3.5 2.5 3.5 5',
  delete: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
  edit: 'M4 20l1-5L16 4l4 4L9 19z',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.7M12 17v.01',
  hidden:
    'M3 3l18 18M10 6.2A9 9 0 0 1 12 6c5 0 8 4 9 6a14 14 0 0 1-2.5 3.3M6.5 7.7A14 14 0 0 0 3 12c1 2 4 6 9 6a9 9 0 0 0 4-1',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  login: 'M14 4h5v16h-5M4 12h11M11 8l4 4-4 4',
  mail: 'M3 6h18v12H3zM3 7l9 7 9-7',
  menu: 'M4 6h16M4 12h16M4 18h16',
  more: 'M12 5v.01M12 12v.01M12 19v.01',
  news: 'M3 5h18v14H3zM7 9h4v6H7zM15 9h2M15 13h2',
  panel: 'M3 4h18v16H3zM9 4v16',
  person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 20c0-3.5 3.5-5.5 8-5.5s8 2 8 5.5',
  phone:
    'M5 3h4l1.5 5-2.5 1.5a12 12 0 0 0 6.5 6.5L16 13.5l5 1.5v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z',
  'priority-low': 'M5 6l7 5 7-5M5 13l7 5 7-5',
  'priority-medium': 'M5 9h14M5 15h14',
  'priority-urgent': 'M5 11l7-5 7 5M5 18l7-5 7 5',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13M15.5 15.5L21 21',
  send: 'M3 3l18 9-18 9 3-9zM6 12h14',
  summary: 'M3 10l9-7 9 7v10h-6v-6H9v6H3z',
  team: 'M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M5 20c0-3.6 3-5.8 7-5.8s7 2.2 7 5.8M4 12a2.5 2.5 0 0 1 0-5M20 12a2.5 2.5 0 0 0 0-5',
  today: 'M20 11v9H4V4h12M9 11l3 3 9-10',
  visible:
    'M3 12c1-2 4-6 9-6s8 4 9 6c-1 2-4 6-9 6s-8-4-9-6M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5',
} as const;

export type IconName = keyof typeof ICON_PATHS;

/** Outline icon. Without a label it is decorative and stays hidden from screen readers. */
@Component({
  selector: 'app-icon',
  template: `<svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="path()" /></svg>`,
  styleUrl: './icon.scss',
  host: {
    '[attr.role]': 'label() ? "img" : null',
    '[attr.aria-label]': 'label() || null',
    '[attr.aria-hidden]': 'label() ? null : true',
  },
})
export class Icon {
  readonly name = input.required<IconName>();
  readonly label = input('');
  protected readonly path = computed(() => ICON_PATHS[this.name()]);
}
