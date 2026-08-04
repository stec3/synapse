import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { Plus, X } from 'lucide-react';

import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { can } from '../lib/roles';
import { useBoardSocket, type ServerEvent } from '../lib/useBoardSocket';
import type { Board, Card, Comment, List, Presence } from '../types';
import { Column } from '../components/Column';
import { CardOverlay } from '../components/CardItem';
import { CardPanel } from '../components/CardPanel';

export function BoardPage() {
  const { boardId } = useParams<{ boardId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeCard, setActiveCard] = useState<Card | null>(null);
  const [isAddingList, setIsAddingList] = useState(false);
  const [listDraft, setListDraft] = useState('');
  const [presenti, setPresenti] = useState<Presence[]>([]);
  const [cardAperta, setCardAperta] = useState<string | null>(null);
  // I commenti che arrivano dal WebSocket si accumulano qui e li consuma il
  // pannello, se è aperto sulla card giusta. Tenerli nella board e non nel
  // pannello significa non perderli mentre il pannello è chiuso.
  const [commentiArrivati, setCommentiArrivati] = useState<Comment[]>([]);
  const [commentiRimossi, setCommentiRimossi] = useState<string[]>([]);

  const canWrite = can(board?.role, 'content:write');
  const canModerate = board?.role === 'owner' || board?.role === 'admin';

  const sensors = useSensors(
    // Otto pixel di soglia: senza, un semplice clic su una card verrebbe letto
    // come l'inizio di un trascinamento e i pulsanti dentro la card
    // smetterebbero di funzionare.
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const reload = useCallback(async () => {
    if (!boardId) return;
    try {
      setBoard(await api.getBoard(boardId));
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Errore sconosciuto');
    } finally {
      setIsLoading(false);
    }
  }, [boardId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  /**
   * Gli eventi che arrivano dagli altri client.
   *
   * Si applicano allo stato locale invece di ricaricare tutta la board: una
   * ricarica a ogni tasto premuto da un collega farebbe saltare lo schermo e
   * perderebbe quello che si sta scrivendo in quel momento.
   */
  const handleServerEvent = useCallback(
    ({ event, payload }: ServerEvent) => {
      // Presenza e commenti non toccano la struttura della board: si trattano
      // prima, e si esce.
      if (event === 'presence') {
        setPresenti(payload as Presence[]);
        return;
      }
      if (event === 'comment:created') {
        setCommentiArrivati((precedenti) => [...precedenti, payload as Comment]);
        return;
      }
      if (event === 'comment:deleted') {
        setCommentiRimossi((precedenti) => [...precedenti, (payload as { id: string }).id]);
        return;
      }

      setBoard((previous) => {
        if (!previous) return previous;

        switch (event) {
          case 'board:updated': {
            const next = payload as { title: string };
            return { ...previous, title: next.title };
          }

          case 'list:created': {
            const list = payload as List;
            // Se l'evento arriva due volte (riconnessione, doppio invio) la
            // lista non deve comparire in doppio.
            if (previous.lists.some((item) => item.id === list.id)) return previous;
            return { ...previous, lists: [...previous.lists, list] };
          }

          case 'list:updated': {
            const list = payload as List;
            return {
              ...previous,
              lists: previous.lists.map((item) =>
                item.id === list.id ? { ...item, title: list.title } : item,
              ),
            };
          }

          case 'list:deleted': {
            const { id } = payload as { id: string };
            return { ...previous, lists: previous.lists.filter((item) => item.id !== id) };
          }

          case 'card:created': {
            const card = payload as Card;
            return {
              ...previous,
              lists: previous.lists.map((list) =>
                list.id === card.listId && !list.cards.some((item) => item.id === card.id)
                  ? { ...list, cards: [...list.cards, card] }
                  : list,
              ),
            };
          }

          case 'card:updated': {
            const card = payload as Card;
            return {
              ...previous,
              lists: previous.lists.map((list) => ({
                ...list,
                cards: list.cards.map((item) => (item.id === card.id ? { ...item, ...card } : item)),
              })),
            };
          }

          case 'card:moved': {
            const move = payload as {
              id: string;
              fromListId: string;
              listId: string;
              position: number;
            };

            const card = previous.lists
              .flatMap((list) => list.cards)
              .find((item) => item.id === move.id);
            if (!card) return previous;

            return {
              ...previous,
              lists: previous.lists.map((list) => {
                // Prima si toglie dalla lista di partenza, poi si inserisce
                // nella posizione dichiarata dal server: è il server ad avere
                // l'ordine giusto, non il calcolo locale.
                const withoutCard = list.cards.filter((item) => item.id !== move.id);
                if (list.id !== move.listId) return { ...list, cards: withoutCard };

                const cards = [...withoutCard];
                cards.splice(move.position, 0, { ...card, listId: move.listId });
                return { ...list, cards };
              }),
            };
          }

          case 'card:deleted': {
            const { id } = payload as { id: string };
            return {
              ...previous,
              lists: previous.lists.map((list) => ({
                ...list,
                cards: list.cards.filter((item) => item.id !== id),
              })),
            };
          }

          default:
            return previous;
        }
      });

      // La board cancellata sotto i piedi è l'unico caso in cui restare qui non
      // avrebbe senso: si torna al workspace con un messaggio.
      if (event === 'board:deleted') {
        setError('Questa board è stata eliminata.');
        setBoard(null);
      }
    },
    [],
  );

  useBoardSocket(boardId, handleServerEvent);

  /**
   * Ogni scrittura è ottimistica: lo schermo cambia subito e la chiamata parte
   * dopo. Se il server rifiuta, si ricarica tutto e si mostra l'errore — è il
   * compromesso giusto per un'app di questo tipo, dove l'attesa di una
   * risposta a ogni clic si sentirebbe come lentezza.
   */
  async function run(action: () => Promise<unknown>) {
    try {
      await action();
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Errore sconosciuto');
      void reload();
    }
  }

  function findListOfCard(cardId: string): List | undefined {
    return board?.lists.find((list) => list.cards.some((card) => card.id === cardId));
  }

  function handleDragStart(event: DragStartEvent) {
    const card = event.active.data.current?.card as Card | undefined;
    setActiveCard(card ?? null);
    document.body.classList.add('dragging');
  }

  /**
   * Il passaggio da una lista all'altra avviene mentre si trascina, non al
   * rilascio: è ciò che fa vedere lo spazio aprirsi sotto il dito. Qui si
   * aggiorna solo lo stato locale; il server lo si avvisa alla fine, una volta
   * sola, invece che a ogni pixel di movimento.
   */
  function handleDragOver(event: DragOverEvent) {
    const { active, over } = event;
    if (!over || !board) return;

    const activeId = String(active.id);
    const overId = String(over.id);

    const sourceList = findListOfCard(activeId);
    const targetList =
      over.data.current?.type === 'list'
        ? board.lists.find((list) => list.id === overId)
        : findListOfCard(overId);

    if (!sourceList || !targetList || sourceList.id === targetList.id) return;

    setBoard((previous) => {
      if (!previous) return previous;

      const card = sourceList.cards.find((item) => item.id === activeId);
      if (!card) return previous;

      const overIndex = targetList.cards.findIndex((item) => item.id === overId);
      const insertAt = overIndex >= 0 ? overIndex : targetList.cards.length;

      return {
        ...previous,
        lists: previous.lists.map((list) => {
          if (list.id === sourceList.id) {
            return { ...list, cards: list.cards.filter((item) => item.id !== activeId) };
          }
          if (list.id === targetList.id) {
            const cards = [...list.cards];
            cards.splice(insertAt, 0, { ...card, listId: targetList.id });
            return { ...list, cards };
          }
          return list;
        }),
      };
    });
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    setActiveCard(null);
    document.body.classList.remove('dragging');

    if (!over || !board) return;

    const activeId = String(active.id);
    const overId = String(over.id);

    // A questo punto handleDragOver ha già spostato la card nella lista
    // giusta: qui resta solo da sistemare la posizione al suo interno.
    const list = findListOfCard(activeId);
    if (!list) return;

    const oldIndex = list.cards.findIndex((card) => card.id === activeId);
    const overIndex = list.cards.findIndex((card) => card.id === overId);
    const newIndex = overIndex >= 0 ? overIndex : list.cards.length - 1;

    if (oldIndex !== newIndex) {
      setBoard((previous) =>
        previous
          ? {
              ...previous,
              lists: previous.lists.map((item) =>
                item.id === list.id ? { ...item, cards: arrayMove(item.cards, oldIndex, newIndex) } : item,
              ),
            }
          : previous,
      );
    }

    void run(() => api.moveCard(activeId, list.id, newIndex));
  }

  // --- Azioni ------------------------------------------------------------

  function addCard(listId: string, title: string) {
    void run(async () => {
      const card = await api.createCard(listId, title);
      setBoard((previous) =>
        previous
          ? {
              ...previous,
              lists: previous.lists.map((list) =>
                list.id === listId ? { ...list, cards: [...list.cards, card] } : list,
              ),
            }
          : previous,
      );
    });
  }

  /** Il pannello ha già scritto sul server: qui si allinea solo la board dietro. */
  function applicaModificaCard(id: string, patch: { title?: string; description?: string }) {
    setBoard((previous) =>
      previous
        ? {
            ...previous,
            lists: previous.lists.map((list) => ({
              ...list,
              cards: list.cards.map((card) => (card.id === id ? { ...card, ...patch } : card)),
            })),
          }
        : previous,
    );
  }

  function deleteCard(id: string) {
    if (cardAperta === id) setCardAperta(null);
    setBoard((previous) =>
      previous
        ? {
            ...previous,
            lists: previous.lists.map((list) => ({
              ...list,
              cards: list.cards.filter((card) => card.id !== id),
            })),
          }
        : previous,
    );
    void run(() => api.deleteCard(id));
  }

  function addList(title: string) {
    if (!board) return;
    void run(async () => {
      const list = await api.createList(board.id, title);
      setBoard((previous) => (previous ? { ...previous, lists: [...previous.lists, list] } : previous));
    });
  }

  function renameList(id: string, title: string) {
    setBoard((previous) =>
      previous
        ? { ...previous, lists: previous.lists.map((list) => (list.id === id ? { ...list, title } : list)) }
        : previous,
    );
    void run(() => api.renameList(id, title));
  }

  function deleteList(id: string) {
    setBoard((previous) =>
      previous ? { ...previous, lists: previous.lists.filter((list) => list.id !== id) } : previous,
    );
    void run(() => api.deleteList(id));
  }

  // --- Rendering ---------------------------------------------------------

  if (isLoading) {
    return <p className="p-8 text-slate-500">Caricamento…</p>;
  }

  if (!board) {
    return (
      <div className="p-8">
        <p className="mb-3 text-slate-700">Impossibile caricare la board.</p>
        {error && <p className="mb-3 text-sm text-red-600">{error}</p>}
        <button onClick={() => navigate('/')} className="rounded-md bg-slate-800 px-3 py-1.5 text-white dark:bg-slate-700">
          Torna ai workspace
        </button>
      </div>
    );
  }

  const totalCards = board.lists.reduce((sum, list) => sum + list.cards.length, 0);

  return (
    <div className="min-h-screen p-6">
      <Link to={`/workspace/${board.workspaceId}`} className="text-sm text-slate-500 hover:underline">
        ← Torna al workspace
      </Link>

      <header className="mb-5 mt-2 flex items-end gap-3">
        <div className="flex-1">
          <h1 className="text-2xl font-bold">{board.title}</h1>
          <p className="text-sm text-slate-500">
            {board.lists.length} liste · {totalCards} card
          </p>
        </div>

        {/* Chi sta guardando la board adesso. Le iniziali e non i nomi per
            interi: in cima alla pagina lo spazio è poco e servono a
            riconoscere, non a leggere. */}
        {presenti.length > 0 && (
          <ul className="flex items-center -space-x-1.5">
            {presenti.map((persona) => (
              <li
                key={persona.id}
                title={persona.name}
                className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-surface bg-slate-700 text-[11px] font-semibold uppercase text-white dark:border-slate-950"
              >
                {persona.name.slice(0, 2)}
              </li>
            ))}
          </ul>
        )}

        {!canWrite && (
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            Sola lettura ({board.role})
          </span>
        )}
      </header>

      {error && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
          <span className="flex-1">{error}</span>
          <button onClick={() => setError(null)} aria-label="Chiudi">
            <X size={16} />
          </button>
        </div>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={() => {
          setActiveCard(null);
          document.body.classList.remove('dragging');
          void reload();
        }}
      >
        <div className="board-scroller">
          {board.lists.map((list) => (
            <Column
              key={list.id}
              list={list}
              canWrite={canWrite}
              onAddCard={addCard}
              onRenameList={renameList}
              onDeleteList={deleteList}
              onOpenCard={setCardAperta}
              onDeleteCard={deleteCard}
            />
          ))}

          {canWrite && (
            <div className="w-72 shrink-0">
              {isAddingList ? (
                <div className="rounded-xl bg-slate-200/70 p-3 dark:bg-slate-800/60">
                  <input
                    autoFocus
                    value={listDraft}
                    onChange={(event) => setListDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && listDraft.trim()) {
                        addList(listDraft.trim());
                        setListDraft('');
                        setIsAddingList(false);
                      }
                      if (event.key === 'Escape') {
                        setListDraft('');
                        setIsAddingList(false);
                      }
                    }}
                    placeholder="Nome della lista"
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              ) : (
                <button
                  onClick={() => setIsAddingList(true)}
                  className="flex w-full items-center gap-1.5 rounded-xl bg-slate-200/50 p-3 text-sm text-slate-600 hover:bg-slate-200 dark:bg-slate-800/50"
                >
                  <Plus size={16} /> Aggiungi una lista
                </button>
              )}
            </div>
          )}
        </div>

        {/* L'overlay è disegnato fuori dalle colonne: così la card trascinata
            non viene tagliata dai bordi della lista né finisce sotto le altre. */}
        <DragOverlay>{activeCard ? <CardOverlay card={activeCard} /> : null}</DragOverlay>
      </DndContext>

      {cardAperta && user && (
        <CardPanel
          // La key monta un pannello nuovo quando cambia la card: senza,
          // React riuserebbe lo stesso e i campi resterebbero pieni del
          // testo della card precedente.
          key={cardAperta}
          cardId={cardAperta}
          canWrite={canWrite}
          canModerate={canModerate}
          currentUserId={user.id}
          onClose={() => setCardAperta(null)}
          onCardSaved={applicaModificaCard}
          liveComments={commentiArrivati}
          liveDeletions={commentiRimossi}
        />
      )}
    </div>
  );
}
