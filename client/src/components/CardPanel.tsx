import { useEffect, useRef, useState } from 'react';
import { Send, Trash2, X } from 'lucide-react';

import { api } from '../lib/api';
import { quandoRelativo } from '../lib/activityText';
import type { CardDetail, Comment } from '../types';

interface Props {
  cardId: string;
  canWrite: boolean;
  currentUserId: string;
  canModerate: boolean;
  onClose: () => void;
  onCardSaved: (cardId: string, patch: { title?: string; description?: string }) => void;
  /** I commenti che arrivano dal WebSocket mentre il pannello è aperto. */
  liveComments: Comment[];
  liveDeletions: string[];
}

/**
 * Il dettaglio di una card: descrizione e discussione.
 *
 * Sta in un pannello laterale e non in una pagina propria perché la board
 * dietro resta il contesto: chiudere il pannello non deve costare un
 * caricamento e la perdita della posizione di scorrimento.
 */
export function CardPanel({
  cardId,
  canWrite,
  currentUserId,
  canModerate,
  onClose,
  onCardSaved,
  liveComments,
  liveDeletions,
}: Props) {
  const [card, setCard] = useState<CardDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const fondo = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api
      .getCard(cardId)
      .then((dettaglio) => {
        setCard(dettaglio);
        setTitle(dettaglio.title);
        setDescription(dettaglio.description);
      })
      .catch((caught: Error) => setError(caught.message));
  }, [cardId]);

  // I commenti arrivati dal WebSocket si innestano qui, così la discussione
  // cresce sotto gli occhi di chi la sta leggendo.
  useEffect(() => {
    if (!liveComments.length) return;
    setCard((precedente) => {
      if (!precedente) return precedente;
      const nuovi = liveComments.filter(
        (commento) =>
          commento.cardId === precedente.id &&
          !precedente.comments.some((esistente) => esistente.id === commento.id),
      );
      return nuovi.length ? { ...precedente, comments: [...precedente.comments, ...nuovi] } : precedente;
    });
  }, [liveComments]);

  useEffect(() => {
    if (!liveDeletions.length) return;
    setCard((precedente) =>
      precedente
        ? { ...precedente, comments: precedente.comments.filter((c) => !liveDeletions.includes(c.id)) }
        : precedente,
    );
  }, [liveDeletions]);

  useEffect(() => {
    fondo.current?.scrollIntoView({ block: 'nearest' });
  }, [card?.comments.length]);

  async function invia() {
    const body = draft.trim();
    if (!body || !card) return;

    setDraft('');
    try {
      const commento = await api.addComment(card.id, body);
      setCard((precedente) =>
        precedente ? { ...precedente, comments: [...precedente.comments, commento] } : precedente,
      );
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Errore sconosciuto');
      setDraft(body);
    }
  }

  async function elimina(id: string) {
    try {
      await api.deleteComment(id);
      setCard((precedente) =>
        precedente
          ? { ...precedente, comments: precedente.comments.filter((c) => c.id !== id) }
          : precedente,
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Errore sconosciuto');
    }
  }

  /** Salva solo quello che è davvero cambiato: una PATCH vuota il server la rifiuta. */
  async function salva(patch: { title?: string; description?: string }) {
    if (!card) return;

    const cambiato = Object.entries(patch).filter(
      ([chiave, valore]) => valore !== card[chiave as 'title' | 'description'],
    );
    if (!cambiato.length) return;

    const dati = Object.fromEntries(cambiato);
    try {
      await api.updateCard(card.id, dati);
      setCard((precedente) => (precedente ? { ...precedente, ...dati } : precedente));
      onCardSaved(card.id, dati);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Errore sconosciuto');
    }
  }

  return (
    <aside className="fixed inset-y-0 right-0 z-20 flex w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
      <header className="flex items-start gap-2 border-b border-slate-200 p-4 dark:border-slate-700">
        {card ? (
          <input
            value={title}
            disabled={!canWrite}
            onChange={(event) => setTitle(event.target.value)}
            onBlur={() => (title.trim() ? void salva({ title: title.trim() }) : setTitle(card.title))}
            onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
            aria-label="Titolo della card"
            className="flex-1 rounded border border-transparent bg-transparent px-1 py-0.5 text-lg font-semibold hover:border-slate-300 focus:border-slate-400 focus:outline-none dark:hover:border-slate-600"
          />
        ) : (
          <h2 className="flex-1 text-lg font-semibold">Caricamento…</h2>
        )}
        <button
          onClick={onClose}
          aria-label="Chiudi il pannello"
          className="mt-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
        >
          <X size={18} />
        </button>
      </header>

      {error && <p className="m-4 rounded-lg bg-red-50 p-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>}

      <div className="flex-1 overflow-y-auto p-4">
        <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Descrizione
        </label>
        <textarea
          rows={3}
          value={description}
          disabled={!canWrite}
          onChange={(event) => setDescription(event.target.value)}
          // Si salva quando il campo perde il fuoco, non a ogni tasto: una
          // richiesta per lettera digitata sarebbe uno spreco e farebbe
          // lampeggiare gli altri client a ogni carattere.
          onBlur={() => void salva({ description })}
          placeholder={canWrite ? 'A cosa serve questa card?' : 'Nessuna descrizione'}
          className="mb-6 mt-1 w-full resize-none rounded-lg border border-slate-300 p-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:disabled:bg-slate-800/50"
        />

        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Discussione ({card?.comments.length ?? 0})
        </p>

        <ul className="flex flex-col gap-3">
          {card?.comments.map((commento) => (
            <li key={commento.id} className="group rounded-lg bg-slate-50 p-3 dark:bg-slate-800">
              <div className="mb-1 flex items-center gap-2">
                <span className="text-sm font-medium">{commento.author.name}</span>
                <span className="flex-1 text-xs text-slate-400">
                  {quandoRelativo(commento.createdAt)}
                </span>
                {(commento.authorId === currentUserId || canModerate) && (
                  <button
                    onClick={() => void elimina(commento.id)}
                    aria-label="Elimina il commento"
                    className="opacity-0 transition group-hover:opacity-100 focus:opacity-100 text-slate-300 hover:text-red-500"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
              {/* whitespace-pre-wrap: gli a capo scritti da chi commenta
                  restano dove li ha messi, invece di collassare in una riga. */}
              <p className="whitespace-pre-wrap text-sm leading-snug">{commento.body}</p>
            </li>
          ))}
        </ul>

        {card?.comments.length === 0 && (
          <p className="text-sm text-slate-500">Ancora nessun commento.</p>
        )}

        <div ref={fondo} />
      </div>

      {canWrite && (
        <div className="flex items-end gap-2 border-t border-slate-200 p-4 dark:border-slate-700">
          <textarea
            rows={2}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                void invia();
              }
            }}
            placeholder="Scrivi un commento…"
            className="flex-1 resize-none rounded-lg border border-slate-300 p-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400 dark:border-slate-700 dark:bg-slate-800"
          />
          <button
            onClick={() => void invia()}
            disabled={!draft.trim()}
            aria-label="Invia il commento"
            className="rounded-lg bg-slate-800 p-2 text-white hover:bg-slate-700 disabled:opacity-40 dark:bg-slate-700"
          >
            <Send size={16} />
          </button>
        </div>
      )}
    </aside>
  );
}
