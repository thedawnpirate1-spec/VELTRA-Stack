import { Component, computed, inject, OnInit, output, signal } from '@angular/core';
import { Router } from '@angular/router';
import { t } from '../core/i18n/language';
import { Task } from '../core/models/task.model';
import { BoardTasks } from '../core/services/board-tasks';
import { matchesSearch, STATUS_LABELS } from '../core/utils/task.utils';
import { Dialog } from '../shared/dialog/dialog';
import { Icon } from '../shared/icon/icon';

const MAX_RESULTS = 20;

/** Dialog that finds tasks of the selected board by title or description. */
@Component({
  selector: 'app-search',
  imports: [Dialog, Icon],
  providers: [BoardTasks],
  templateUrl: './search.html',
  styleUrl: './search.scss',
})
export class Search implements OnInit {
  readonly closed = output<void>();

  protected readonly board = inject(BoardTasks);
  private readonly router = inject(Router);
  protected readonly t = t;
  protected readonly statusLabels = STATUS_LABELS;
  protected readonly query = signal('');

  protected readonly matches = computed(() =>
    this.board.tasks().filter((task) => matchesSearch(task, this.query())),
  );
  protected readonly results = computed(() => this.matches().slice(0, MAX_RESULTS));

  ngOnInit() {
    void this.board.load();
  }

  protected openFirst() {
    const [first] = this.results();
    if (first && this.query().trim()) this.open(first);
  }

  protected open(task: Task) {
    this.closed.emit();
    void this.router.navigate(['/board'], { queryParams: { task: task.id } });
  }
}
