const prefix = '/api/join/';

/** Reads or changes another workspace or board than the selected one. `null` means the private or main one. */
export interface Scope {
  team?: string | null;
  board?: string | null;
}

/** Answers after which the selected board, or something on it, may be gone. */
const LOST = [403, 404];
let lostHandler = () => {};

export function onBoardLost(handler: () => void) {
  lostHandler = handler;
}

export function api<T = void>(
  path: string,
  method?: string,
  body?: unknown,
  scope?: Scope,
): Promise<T>;
export async function api(
  path: string,
  method = 'GET',
  body?: unknown,
  { team, board }: Scope = {},
): Promise<unknown> {
  const csrf = document.cookie
    .split('; ')
    .find((cookie) => cookie.startsWith('join_csrf='))
    ?.split('=')[1];
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-CSRFToken': csrf ?? '',
  };
  const teamId = team === undefined ? sessionStorage.getItem('joinTeam') : team;
  const boardId = board === undefined ? sessionStorage.getItem('joinBoard') : board;
  const inBoard = /^(tasks|subtasks|contacts)\//.test(path);
  const inWorkspace = inBoard || /^(projects|overview)\//.test(path);
  if (inWorkspace && teamId) headers['X-Join-Team'] = teamId;
  if (inBoard && boardId) headers['X-Join-Board'] = boardId;
  const response = await fetch(prefix + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  });
  if (!response.ok) {
    if (inBoard && LOST.includes(response.status)) lostHandler();
    const error = await response.json().catch(() => ({}));
    throw Object.assign(new Error(error.detail ?? 'API request failed'), {
      status: response.status,
      retryAfter: response.status === 429 ? Number(response.headers.get('Retry-After')) : undefined,
      body: error,
    });
  }
  const content = await response.text();
  return content ? JSON.parse(content) : undefined;
}
