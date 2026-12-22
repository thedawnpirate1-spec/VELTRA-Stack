import { Component, effect, inject, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { t, Text } from '../core/i18n/language';
import { News, NewsFilter } from '../core/services/news';
import { Updates } from '../core/services/updates';
import { Button } from '../shared/button/button';
import { NewsList } from '../shared/news-list/news-list';
import { UnreadCount } from '../shared/unread-count/unread-count';

const FILTERS: { key: NewsFilter; label: Text }[] = [
  { key: 'all', label: 'All' },
  { key: 'mentions', label: 'Mentions' },
];

/** News of all teams with a filter for mentions. */
@Component({
  selector: 'app-news-page',
  imports: [Button, NewsList, RouterLink, UnreadCount],
  templateUrl: './news-page.html',
  styleUrl: './news-page.scss',
})
export class NewsPage {
  protected readonly news = inject(News);
  private readonly updates = inject(Updates);
  protected readonly t = t;
  protected readonly filters = FILTERS;

  constructor() {
    // The numbers can be a minute old. Together with the list they should fit.
    void this.updates.refresh();
    void this.news.show('all');
    let isFirst = true;
    effect(() => {
      this.updates.changes();
      if (!isFirst) untracked(() => void this.news.refresh());
      isFirst = false;
    });
  }
}
