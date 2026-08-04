import type {
  Activity,
  AdminOverview,
  AdminUser,
  Board,
  BoardSummary,
  Card,
  CardDetail,
  Comment,
  Invitation,
  InvitationPreview,
  List,
  Member,
  Notification,
  Role,
  User,
  Workspace,
  WorkspaceDetail,
} from '../types';

/**
 * Un solo punto di contatto con il server.
 *
 * Tutte le chiamate passano di qui, quindi la gestione degli errori è scritta
 * una volta sola: fetch non lancia eccezioni sugli stati 4xx e 5xx — restituisce
 * una risposta con `ok: false`. Chi lo dimentica scrive codice che tratta un
 * errore 500 come un successo e poi si stupisce del risultato.
 */
async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json' },
    // Il cookie di sessione è httpOnly: il JavaScript non può leggerlo né
    // allegarlo a mano. Senza questa riga il browser non lo manda affatto e
    // ogni chiamata torna 401, anche subito dopo un accesso riuscito.
    credentials: 'include',
    ...options,
  });

  if (!response.ok) {
    // Il server risponde con { error: "..." }: si prova a leggerlo, ma se la
    // risposta non è JSON (un proxy morto, una pagina di errore HTML) non deve
    // fallire il parsing al posto della richiesta.
    const message = await response
      .json()
      .then((body: { error?: string }) => body.error)
      .catch(() => null);

    const error = new Error(message ?? `Errore ${response.status} su ${path}`) as Error & {
      status: number;
    };
    // Lo stato serve a chi chiama: un 401 non è un guasto da mostrare in rosso,
    // è "devi accedere", e si tratta rimandando alla pagina di accesso.
    error.status = response.status;
    throw error;
  }

  // 204 No Content non ha corpo: chiamare .json() qui lancerebbe un errore.
  if (response.status === 204) return undefined as T;

  return response.json() as Promise<T>;
}

export const api = {
  // --- Sessione ----------------------------------------------------------

  register: (data: { name: string; email: string; password: string }) =>
    request<User>('/auth/register', { method: 'POST', body: JSON.stringify(data) }),

  login: (data: { email: string; password: string }) =>
    request<User>('/auth/login', { method: 'POST', body: JSON.stringify(data) }),

  logout: () => request<void>('/auth/logout', { method: 'POST' }),

  me: () => request<User>('/auth/me'),

  // --- Workspace ---------------------------------------------------------

  getWorkspaces: () => request<Workspace[]>('/workspaces'),

  getWorkspace: (id: string) => request<WorkspaceDetail>(`/workspaces/${id}`),

  createWorkspace: (name: string) =>
    request<Workspace>('/workspaces', { method: 'POST', body: JSON.stringify({ name }) }),

  renameWorkspace: (id: string, name: string) =>
    request<Workspace>(`/workspaces/${id}`, { method: 'PATCH', body: JSON.stringify({ name }) }),

  deleteWorkspace: (id: string) => request<void>(`/workspaces/${id}`, { method: 'DELETE' }),

  leaveWorkspace: (id: string) => request<void>(`/workspaces/${id}/leave`, { method: 'POST' }),

  // --- Membri e inviti ---------------------------------------------------

  changeMemberRole: (workspaceId: string, userId: string, role: Role) =>
    request<Member>(`/workspaces/${workspaceId}/members/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),

  removeMember: (workspaceId: string, userId: string) =>
    request<void>(`/workspaces/${workspaceId}/members/${userId}`, { method: 'DELETE' }),

  getInvitations: (workspaceId: string) =>
    request<Invitation[]>(`/workspaces/${workspaceId}/invitations`),

  createInvitation: (workspaceId: string, email: string, role: Role) =>
    request<Invitation>(`/workspaces/${workspaceId}/invitations`, {
      method: 'POST',
      body: JSON.stringify({ email, role }),
    }),

  revokeInvitation: (workspaceId: string, id: string) =>
    request<void>(`/workspaces/${workspaceId}/invitations/${id}`, { method: 'DELETE' }),

  previewInvitation: (token: string) => request<InvitationPreview>(`/invitations/${token}`),

  acceptInvitation: (token: string) =>
    request<Member>(`/invitations/${token}/accept`, { method: 'POST' }),

  // --- Board -------------------------------------------------------------

  getBoard: (id: string) => request<Board>(`/boards/${id}`),

  createBoard: (workspaceId: string, title: string) =>
    request<BoardSummary>('/boards', {
      method: 'POST',
      body: JSON.stringify({ workspaceId, title }),
    }),

  renameBoard: (id: string, title: string) =>
    request<BoardSummary>(`/boards/${id}`, { method: 'PATCH', body: JSON.stringify({ title }) }),

  deleteBoard: (id: string) => request<void>(`/boards/${id}`, { method: 'DELETE' }),

  // --- Contenuto ---------------------------------------------------------

  createList: (boardId: string, title: string) =>
    request<List>('/lists', { method: 'POST', body: JSON.stringify({ boardId, title }) }),

  renameList: (id: string, title: string) =>
    request<List>(`/lists/${id}`, { method: 'PATCH', body: JSON.stringify({ title }) }),

  deleteList: (id: string) => request<void>(`/lists/${id}`, { method: 'DELETE' }),

  createCard: (listId: string, title: string) =>
    request<Card>('/cards', { method: 'POST', body: JSON.stringify({ listId, title }) }),

  updateCard: (id: string, data: { title?: string; description?: string }) =>
    request<Card>(`/cards/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),

  moveCard: (id: string, listId: string, position: number) =>
    request<{ ok: true }>(`/cards/${id}/move`, {
      method: 'PATCH',
      body: JSON.stringify({ listId, position }),
    }),

  deleteCard: (id: string) => request<void>(`/cards/${id}`, { method: 'DELETE' }),

  // --- Discussione -------------------------------------------------------

  getCard: (id: string) => request<CardDetail>(`/cards/${id}`),

  addComment: (cardId: string, body: string) =>
    request<Comment>(`/cards/${cardId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    }),

  deleteComment: (id: string) => request<void>(`/comments/${id}`, { method: 'DELETE' }),

  // --- Attività e notifiche ---------------------------------------------

  getActivity: (workspaceId: string) => request<Activity[]>(`/workspaces/${workspaceId}/activity`),

  getNotifications: () =>
    request<{ notifications: Notification[]; unread: number }>('/notifications'),

  markNotificationsRead: () => request<void>('/notifications/read', { method: 'POST' }),

  // --- Amministrazione dell'istanza --------------------------------------

  getAdminOverview: () => request<AdminOverview>('/admin'),

  setUserSuspended: (id: string, sospeso: boolean) =>
    request<AdminUser>(`/admin/utenti/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ sospeso }),
    }),

  deleteUser: (id: string) =>
    request<{ eliminato: string; workspaceRimossi: number }>(`/admin/utenti/${id}`, {
      method: 'DELETE',
    }),
};
