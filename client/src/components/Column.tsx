import { useState } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Plus, Trash2, X } from 'lucide-react';
import type { List } from '../types';
import { CardItem } from './CardItem';

interface Props {
  list: List;
  /** Un viewer vede la board ma non la tocca: niente pulsanti, niente rinomina. */
  canWrite: boolean;
  onAddCard: (listId: string, title: string) => void;
  onRenameList: (id: string, title: string) => void;
  onDeleteList: (id: string) => void;
  onOpenCard: (id: string) => void;
  onDeleteCard: (id: string) => void;
}

export function Column({
  list,
  canWrite,
  onAddCard,
  onRenameList,
  onDeleteList,
  onOpenCard,
  onDeleteCard,
}: Props) {
  const [isAdding, setIsAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const [isRenaming, setIsRenaming] = useState(false);
  const [titleDraft, setTitleDraft] = useState(list.title);

  // La colonna è essa stessa una zona di rilascio: senza, una lista vuota non
  // accetterebbe card, perché non avrebbe nessun elemento sopra cui lasciarle.
  const { setNodeRef, isOver } = useDroppable({
    id: list.id,
    data: { type: 'list', list },
  });

  function submitCard() {
    const title = draft.trim();
    if (title) onAddCard(list.id, title);
    setDraft('');
    setIsAdding(false);
  }

  function commitTitle() {
    const title = titleDraft.trim();
    if (title && title !== list.title) onRenameList(list.id, title);
    else setTitleDraft(list.title);
    setIsRenaming(false);
  }

  return (
    <section
      ref={setNodeRef}
      className={`flex w-72 shrink-0 flex-col rounded-xl bg-slate-200/70 p-3 transition dark:bg-slate-800/60 ${
        isOver ? 'ring-2 ring-slate-400' : ''
      }`}
    >
      <header className="mb-2 flex items-center gap-2">
        {isRenaming ? (
          <input
            autoFocus
            value={titleDraft}
            onChange={(event) => setTitleDraft(event.target.value)}
            onBlur={commitTitle}
            onKeyDown={(event) => {
              if (event.key === 'Enter') commitTitle();
              if (event.key === 'Escape') {
                setTitleDraft(list.title);
                setIsRenaming(false);
              }
            }}
            className="flex-1 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-sm font-semibold"
          />
        ) : (
          <button
            onClick={() => canWrite && setIsRenaming(true)}
            disabled={!canWrite}
            className="flex-1 cursor-default text-left text-sm font-semibold"
          >
            {list.title}
            <span className="ml-2 font-normal text-slate-500">{list.cards.length}</span>
          </button>
        )}

        {canWrite && (
          <button
            onClick={() => onDeleteList(list.id)}
            aria-label={`Elimina la lista ${list.title}`}
            className="text-slate-400 hover:text-red-500"
          >
            <Trash2 size={15} />
          </button>
        )}
      </header>

      {/* SortableContext dice a dnd-kit quali elementi sono riordinabili e in
          che ordine stanno adesso: senza, le card si potrebbero prendere ma
          non saprebbero dove ricollocarsi. */}
      <SortableContext items={list.cards.map((card) => card.id)} strategy={verticalListSortingStrategy}>
        <ul className="flex min-h-[8px] flex-col gap-2">
          {list.cards.map((card) => (
            <CardItem
              key={card.id}
              card={card}
              canWrite={canWrite}
              onOpen={onOpenCard}
              onDelete={onDeleteCard}
            />
          ))}
        </ul>
      </SortableContext>

      {!canWrite ? null : isAdding ? (
        <div className="mt-2">
          <textarea
            autoFocus
            rows={2}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              // Invio conferma, Maiusc+Invio va a capo: è la convenzione di
              // ogni app di questo tipo, e non averla si nota subito.
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                submitCard();
              }
              if (event.key === 'Escape') {
                setDraft('');
                setIsAdding(false);
              }
            }}
            placeholder="Titolo della card"
            className="w-full resize-none rounded-lg border border-slate-300 p-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
          />
          <div className="mt-1 flex items-center gap-2">
            <button
              onClick={submitCard}
              className="rounded-md bg-slate-800 px-2.5 py-1 text-sm text-white hover:bg-slate-700 dark:bg-slate-700"
            >
              Aggiungi
            </button>
            <button
              onClick={() => {
                setDraft('');
                setIsAdding(false);
              }}
              aria-label="Annulla"
              className="text-slate-500 hover:text-slate-700"
            >
              <X size={18} />
            </button>
          </div>
        </div>
      ) : (
        <button
          onClick={() => setIsAdding(true)}
          className="mt-2 flex items-center gap-1.5 rounded-md px-1 py-1.5 text-sm text-slate-600 hover:bg-slate-300/60 dark:hover:bg-slate-700/60"
        >
          <Plus size={16} /> Aggiungi una card
        </button>
      )}
    </section>
  );
}
