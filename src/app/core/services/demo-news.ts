import { NewsEntry } from './news';

const HOUR = 60;

/** Sample news for guests. They exist only in the browser and fit the sample projects of the server. */
export function createDemoNews(): NewsEntry[] {
  const entries: (Pick<NewsEntry, 'kind' | 'actor' | 'title' | 'project_name' | 'status'> & {
    minutes: number;
    unread: boolean;
  })[] = [
    {
      kind: 'mentioned',
      actor: 'Mia Keller',
      title: 'Mobile Navigation prüfen',
      project_name: 'Website',
      status: '',
      minutes: 8,
      unread: true,
    },
    {
      kind: 'task_moved',
      actor: 'Jonas Weber',
      title: 'App-Icons austauschen',
      project_name: 'Mobile App',
      status: 'done',
      minutes: 23,
      unread: true,
    },
    {
      kind: 'task_moved',
      actor: 'Nora Stein',
      title: 'Newsletter finalisieren',
      project_name: 'Marketing',
      status: 'in_progress',
      minutes: HOUR,
      unread: true,
    },
    {
      kind: 'commented',
      actor: 'Lina Koch',
      title: 'Bilder für die Kampagne auswählen',
      project_name: 'Marketing',
      status: '',
      minutes: 3 * HOUR,
      unread: false,
    },
    {
      kind: 'project_created',
      actor: 'Mia Keller',
      title: 'Website',
      project_name: 'Website',
      status: '',
      minutes: 26 * HOUR,
      unread: false,
    },
  ];
  return entries.map(({ minutes, ...entry }, index) => ({
    ...entry,
    id: entries.length - index,
    created_at: new Date(Date.now() - minutes * 60_000).toISOString(),
    team: '',
    team_name: '',
    project: null,
    board: null,
    task: null,
    comment: null,
    notification: null,
  }));
}
