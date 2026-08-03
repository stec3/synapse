import { useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Trash2 } from 'lucide-react';
import type { Card } from '../types';

interface Props {
  card: Card;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
}

export function CardItem({ card, onRename, onDelete }: Props) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(card.title);

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: card.id,
    // Il tipo viaggia insieme all'elemento trascinato: serve a distinguere una
    // card da una colonna quando si decide dove può essere lasciata.
    data: { type: 'card', card },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    // La card trascinata resta al suo posto ma quasi invisibile: è il
    // "fantasma" che mostra da dove viene, mentre l'overlay segue il dito.
    opacity: isDragging ? 0.35 : 1,
  };

  function commit() {
    const title = draft.trim();
    if (title && title !== card.title) onRename(card.id, title);
    else setDraft(card.title);
    setIsEditing(false);
  }

  return (
    <li
      ref={setNodeRef}
      style={style}
      // select-none: senza, trascinando si seleziona il testo delle card e
      // della pagina, e il gesto sembra rotto anche quando funziona.
      className="group flex select-none items-start gap-2 rounded-lg border border-slate-200 bg-white p-2.5 shadow-sm hover:border-slate-300"
    >
      <button
        {...attributes}
        {...listeners}
        aria-label={`Sposta ${card.title}`}
        className="mt-0.5 cursor-grab text-slate-300 hover:text-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 rounded"
      >
        <GripVertical size={16} />
      </button>

      {isEditing ? (
        <input
          autoFocus
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commit();
            if (event.key === 'Escape') {
              setDraft(card.title);
              setIsEditing(false);
            }
          }}
          className="flex-1 rounded border border-slate-300 px-1.5 py-0.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
        />
      ) : (
        <button
          onClick={() => setIsEditing(true)}
          className="flex-1 text-left text-sm leading-snug"
        >
          {card.title}
        </button>
      )}

      <button
        onClick={() => onDelete(card.id)}
        aria-label={`Elimina ${card.title}`}
        // Invisibile finché non si passa sopra, ma sempre raggiungibile da
        // tastiera: nascondere con opacity e non con display lo consente.
        className="opacity-0 transition group-hover:opacity-100 focus:opacity-100 text-slate-300 hover:text-red-500"
      >
        <Trash2 size={15} />
      </button>
    </li>
  );
}

/** La card che segue il puntatore mentre si trascina. */
export function CardOverlay({ card }: { card: Card }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-slate-300 bg-white p-2.5 shadow-lg rotate-2">
      <GripVertical size={16} className="mt-0.5 text-slate-400" />
      <span className="text-sm leading-snug">{card.title}</span>
    </div>
  );
}
