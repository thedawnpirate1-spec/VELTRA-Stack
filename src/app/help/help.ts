import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { APP_NAME } from '../core/brand';
import { t, Text } from '../core/i18n/language';
import { DocumentPage } from '../shared/document-page/document-page';

const GUIDE: { title: Text; text: Text }[] = [
  {
    title: 'Overview and Today',
    text: 'The overview shows the next tasks of the board that is open. Tick a task to finish it, tick it again to reopen it. Today lists everything that is due today or overdue.',
  },
  {
    title: 'The board',
    text: 'The board has four columns: To do, In progress, Await feedback and Done. Drag a card into another column, or open it and change its status there. That also works with the keyboard.',
  },
  {
    title: 'Create tasks',
    text: 'Use the button at the top or the plus of a column. A task needs a title, a due date and a category. Priority, contacts and subtasks are optional.',
  },
  {
    title: 'Contacts',
    text: 'Contacts are an address book for each board. You can assign them to tasks. They do not get access to the board.',
  },
  {
    title: 'Teams, projects and boards',
    text: 'Create a team under Workspaces and invite people by email. Every team can have several projects, and each project its own boards. Guests only see the shared demo board.',
  },
  {
    title: 'Comments and mentions',
    text: 'In a team, open a task to write comments and mention people. Mentioned people find it under Mentions.',
  },
  {
    title: 'Delete or archive',
    text: 'Deleting a task cannot be undone. Projects and boards are only archived and can be restored.',
  },
];

/** Short guide to all main features. */
@Component({
  selector: 'app-help',
  imports: [DocumentPage, RouterLink],
  template: `
    <app-document-page>
      <section>
        <h2>{{ t('What is {name}?', { name }) }}</h2>
        <p>
          {{
            t(
              '{name} organizes tasks on boards, alone or in a team. It started as a student project and is meant for demonstration, not for business use.',
              { name }
            )
          }}
        </p>
      </section>
      <section>
        <h2>{{ t('How it works') }}</h2>
        @for (step of guide; track step.title) {
          <h3>{{ t(step.title) }}</h3>
          <p>{{ t(step.text) }}</p>
        }
      </section>
      <section>
        <h2>{{ t('Questions?') }}</h2>
        <p>
          {{ t('You find the contact details here:') }}
          <a routerLink="/legal-notice">{{ t('Legal notice') }}</a>
        </p>
      </section>
    </app-document-page>
  `,
})
export class Help {
  protected readonly t = t;
  protected readonly name = APP_NAME;
  protected readonly guide = GUIDE;
}
