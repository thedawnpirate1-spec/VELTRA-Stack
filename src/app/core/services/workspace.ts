import { computed, signal } from '@angular/core';
import { Text } from '../i18n/language';

export type Role = 'owner' | 'admin' | 'member' | 'viewer';
export const ROLE_LABELS: Record<Role, Text> = {
  owner: 'owner',
  admin: 'admin',
  member: 'member',
  viewer: 'viewer',
};

export interface Person {
  id: number;
  name: string;
  role: Role;
  self: boolean;
}

export interface Team {
  people: Person[];
  successor: string | null;
  role: Role;
  id: string;
  name: string;
  owner: boolean;
  roster: string;
  members: string[];
  pending: string[];
}

export const activeTeam = signal(sessionStorage.getItem('joinTeam'));
export const readOnly = signal(false);
export const activeName = signal(sessionStorage.getItem('joinTeamName'));

export interface Board {
  id: string;
  name: string;
  archived: boolean;
}
export interface Project extends Board {
  due_date: string | null;
  boards: Board[];
}
export const activeBoard = signal(sessionStorage.getItem('joinBoard'));
export const boardLabel = signal('');
export const unavailable = signal(false);

export function selectBoard(project?: Project, board?: Board) {
  if (board) sessionStorage.setItem('joinBoard', board.id);
  else sessionStorage.removeItem('joinBoard');
  activeBoard.set(board?.id ?? null);
  boardLabel.set(project && board ? project.name + ' / ' + board.name : '');
  unavailable.set(false);
}

/** Projects of the selected workspace, `null` until they are loaded. */
export const catalog = signal<Project[] | null>(null);
let catalogGeneration = 0;

/** Active projects with their active boards. The next deadline comes first. */
export const openProjects = computed(() =>
  (catalog() ?? [])
    .filter((project) => !project.archived)
    .sort((a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999'))
    .map((project) => ({ project, boards: project.boards.filter((board) => !board.archived) })),
);

/** Forgets the projects. Needed for every change of team or account. */
export function clearCatalog() {
  catalogGeneration++;
  catalog.set(null);
}

/** Returns a check that turns false as soon as the team or the account has changed. */
export function watchCatalogOwner(): () => boolean {
  const generation = catalogGeneration;
  return () => generation === catalogGeneration;
}

/** Opens a board of the selected workspace. The reload drops all data of the previous board. */
export function openBoard(project?: Project, board?: Board, task?: string) {
  selectBoard(project, board);
  const query = task ? '?task=' + encodeURIComponent(task) : '';
  location.assign(new URL('board' + query, document.baseURI));
}

export function updateBoard(projects: Project[]) {
  catalog.set(projects);
  if (!activeBoard()) return;
  const project = projects.find(
    (p) => !p.archived && p.boards.some((b) => b.id === activeBoard() && !b.archived),
  );
  const board = project?.boards.find((b) => b.id === activeBoard());
  if (project && board) selectBoard(project, board);
  else unavailable.set(true);
}

/**
 * Guests always work on a board of the sample projects: the one they chose, otherwise the one with
 * the next deadline. Returns whether the chosen board is gone.
 */
export function selectDemoBoard(projects: Project[]): boolean {
  const chosen = activeBoard();
  updateBoard(projects);
  if (chosen && !unavailable()) return false;
  const next = openProjects().find((entry) => entry.boards.length);
  selectBoard(next?.project, next?.boards[0]);
  return !!chosen;
}

// Session changes invalidate all selections. A team change must keep its IDs
// until the route guard can check membership again on the original deep link.
export function handleSessionMessage(message: unknown, reload: () => void) {
  if (message === 'changed') selectTeam();
  else if (!activeTeam() || message !== activeTeam()) return;
  reload();
}

export function selectTeam(team?: Team, refresh = false) {
  const lostAccess = refresh && !!activeTeam() && !team;
  if (!refresh || (team?.id ?? null) !== activeTeam()) selectBoard();
  if (lostAccess) unavailable.set(true);
  if ((team?.id ?? null) !== activeTeam()) clearCatalog();
  if (team) {
    sessionStorage.setItem('joinTeam', team.id);
    sessionStorage.setItem('joinTeamName', team.name);
  } else {
    sessionStorage.removeItem('joinTeam');
    sessionStorage.removeItem('joinTeamName');
  }
  readOnly.set(team?.role === 'viewer');
  activeTeam.set(team?.id ?? null);
  activeName.set(team?.name ?? null);
}
