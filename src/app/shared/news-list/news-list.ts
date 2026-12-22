import { Component, inject, input } from '@angular/core';
import { formatAge, formatDateTime, t } from '../../core/i18n/language';
import { describeNews, News, NewsEntry } from '../../core/services/news';
import { Avatar } from '../avatar/avatar';

/** News entries that open their task or project. */
@Component({
  selector: 'app-news-list',
  imports: [Avatar],
  template: `
    @for (entry of entries(); track entry.id) {
      <button type="button" class="row" [disabled]="news.busy()" (click)="news.open(entry)">
        <app-avatar [name]="entry.actor" aria-hidden="true" />
        <span class="text">
          <b>{{ entry.actor }}</b> {{ describeNews(entry) }}
          <strong>{{ entry.title }}</strong>
          <small>
            <time [attr.datetime]="entry.created_at" [title]="formatDateTime(entry.created_at)">{{
              formatAge(entry.created_at)
            }}</time>
            {{ placeOf(entry) }}
          </small>
        </span>
        @if (entry.unread) {
          <span class="unread" role="img" [attr.aria-label]="t('Unread')"></span>
        }
      </button>
    }
  `,
  styleUrl: './news-list.scss',
})
export class NewsList {
  readonly entries = input.required<NewsEntry[]>();
  protected readonly news = inject(News);
  protected readonly t = t;
  protected readonly describeNews = describeNews;
  protected readonly formatAge = formatAge;
  protected readonly formatDateTime = formatDateTime;

  protected placeOf({ project_name, team_name }: NewsEntry): string {
    return [project_name, team_name]
      .filter(Boolean)
      .map((name) => `· ${name}`)
      .join(' ');
  }
}
