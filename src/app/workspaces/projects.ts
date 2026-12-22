import { Component, computed, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { serverMessage, t, Text } from '../core/i18n/language';
import { Button } from '../shared/button/button';
import { api } from '../core/services/api';
import {
  activeBoard,
  activeTeam,
  Board,
  Project,
  openBoard,
  selectTeam,
  Team,
  updateBoard,
  watchCatalogOwner,
} from '../core/services/workspace';

@Component({
  selector: 'app-projects',
  imports: [Button, FormsModule],
  templateUrl: './projects.html',
  styleUrl: './workspaces.scss',
})
export class Projects implements OnInit {
  protected readonly t = t;
  team = input<Team>();
  canManage = computed(() => !this.team() || this.team()?.owner || this.team()?.role === 'admin');
  projects = signal<Project[]>([]);
  current = activeBoard;
  busy = signal(false);
  message = signal<Text | ''>('');
  projectName = '';
  creating = signal('');
  boardName = '';
  editing = signal('');
  newName = '';

  ngOnInit() {
    void this.run();
  }

  async run(path?: string, values?: { name: string } | { archived: boolean }, method = 'POST') {
    if (this.busy()) return;
    this.busy.set(true);
    this.message.set('');
    const teamId = this.team()?.id ?? null;
    const isSameOwner = watchCatalogOwner();
    try {
      if (path) {
        await api(path, method, values, teamId);
        this.editing.set('');
        if (method === 'POST') {
          if (path === 'projects/') this.projectName = '';
          else this.boardName = '';
          this.creating.set('');
        }
      }
      const rows = await api<Project[]>('projects/', 'GET', undefined, teamId);
      this.projects.set(rows);
      if (teamId === activeTeam() && isSameOwner()) updateBoard(rows);
      if (path) this.message.set('Changes saved.');
    } catch (error) {
      this.message.set(
        serverMessage(error, 'Could not load or update projects. Refresh and try again.'),
      );
    } finally {
      this.busy.set(false);
    }
  }

  open(project: Project, board: Board) {
    selectTeam(this.team());
    openBoard(project, board);
  }

  rename(item: Board) {
    this.editing.set(item.id);
    this.newName = item.name;
  }

  archive(path: string, item: Board) {
    if (
      !item.archived &&
      !confirm(
        t('Archive {name}? Affected boards will be unavailable until restored.', {
          name: item.name,
        }),
      )
    )
      return;
    void this.run(path, { archived: !item.archived }, 'PATCH');
  }
}
