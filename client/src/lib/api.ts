import type { Board, Card, List } from '../types';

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

    throw new Error(message ?? `Errore ${response.status} su ${path}`);
  }

  // 204 No Content non ha corpo: chiamare .json() qui lancerebbe un errore.
  if (response.status === 204) return undefined as T;

  return response.json() as Promise<T>;
}

export const api = {
  getBoard: () => request<Board>('/board'),

  renameBoard: (id: string, title: string) =>
    request<Board>(`/board/${id}`, { method: 'PATCH', body: JSON.stringify({ title }) }),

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
};
