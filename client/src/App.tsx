import { useCallback, useEffect, useState } from 'react';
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

import { api } from './lib/api';
import type { Board, Card, List } from './types';
import { Column } from './components/Column';
import { CardOverlay } from './components/CardItem';

export default function App() {
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeCard, setActiveCard] = useState<Card | null>(null);
  const [isAddingList, setIsAddingList] = useState(false);
  const [listDraft, setListDraft] = useState('');

  const sensors = useSensors(
    // Otto pixel di soglia: senza, un semplice clic su una card verrebbe letto
    // come l'inizio di un trascinamento e i pulsanti dentro la card
    // smetterebbero di funzionare.
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const reload = useCallback(async () => {
    try {
      setBoard(await api.getBoard());
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Errore sconosciuto');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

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

  function renameCard(id: string, title: string) {
    setBoard((previous) =>
      previous
        ? {
            ...previous,
            lists: previous.lists.map((list) => ({
              ...list,
              cards: list.cards.map((card) => (card.id === id ? { ...card, title } : card)),
            })),
          }
        : previous,
    );
    void run(() => api.updateCard(id, { title }));
  }

  function deleteCard(id: string) {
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
        <button onClick={() => void reload()} className="rounded-md bg-slate-800 px-3 py-1.5 text-white">
          Riprova
        </button>
      </div>
    );
  }

  const totalCards = board.lists.reduce((sum, list) => sum + list.cards.length, 0);

  return (
    <div className="min-h-screen p-6">
      <header className="mb-5">
        <h1 className="text-2xl font-bold">{board.title}</h1>
        <p className="text-sm text-slate-500">
          {board.lists.length} liste · {totalCards} card
        </p>
      </header>

      {error && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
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
              onAddCard={addCard}
              onRenameList={renameList}
              onDeleteList={deleteList}
              onRenameCard={renameCard}
              onDeleteCard={deleteCard}
            />
          ))}

          <div className="w-72 shrink-0">
            {isAddingList ? (
              <div className="rounded-xl bg-slate-200/70 p-3">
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
                  className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
                />
              </div>
            ) : (
              <button
                onClick={() => setIsAddingList(true)}
                className="flex w-full items-center gap-1.5 rounded-xl bg-slate-200/50 p-3 text-sm text-slate-600 hover:bg-slate-200"
              >
                <Plus size={16} /> Aggiungi una lista
              </button>
            )}
          </div>
        </div>

        {/* L'overlay è disegnato fuori dalle colonne: così la card trascinata
            non viene tagliata dai bordi della lista né finisce sotto le altre. */}
        <DragOverlay>{activeCard ? <CardOverlay card={activeCard} /> : null}</DragOverlay>
      </DndContext>
    </div>
  );
}
