import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, MessageSquare, Trash2 } from 'lucide-react';
import type { Card } from '../types';

interface Props {
  card: Card;
  /** Un viewer vede la board ma non la tocca: niente trascinamento, niente pulsanti. */
  canWrite: boolean;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
}

export function CardItem({ card, canWrite, onOpen, onDelete }: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: card.id,
    disabled: !canWrite,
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

  return (
    <li
      ref={setNodeRef}
      style={style}
      // select-none: senza, trascinando si seleziona il testo delle card e
      // della pagina, e il gesto sembra rotto anche quando funziona.
      className="group flex select-none items-start gap-2 rounded-lg border border-slate-200 bg-white p-2.5 shadow-sm hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-slate-600"
    >
      {canWrite && (
        <button
          {...attributes}
          {...listeners}
          aria-label={`Sposta ${card.title}`}
          className="mt-0.5 cursor-grab rounded text-slate-300 hover:text-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
        >
          <GripVertical size={16} />
        </button>
      )}

      {/* Un clic apre il dettaglio: titolo, descrizione e discussione stanno
          tutti lì, invece di essere sparsi tra la card e un menù. */}
      <button onClick={() => onOpen(card.id)} className="flex-1 text-left text-sm leading-snug">
        {card.title}
        {card.description && (
          <MessageSquare size={12} className="ml-1.5 inline text-slate-400" aria-label="ha una descrizione" />
        )}
      </button>

      {canWrite && (
        <button
          onClick={() => onDelete(card.id)}
          aria-label={`Elimina ${card.title}`}
          // Invisibile finché non si passa sopra, ma sempre raggiungibile da
          // tastiera: nascondere con opacity e non con display lo consente.
          className="text-slate-300 opacity-0 transition hover:text-red-500 focus:opacity-100 group-hover:opacity-100"
        >
          <Trash2 size={15} />
        </button>
      )}
    </li>
  );
}

/** La card che segue il puntatore mentre si trascina. */
export function CardOverlay({ card }: { card: Card }) {
  return (
    <div className="flex items-start gap-2 rotate-2 rounded-lg border border-slate-300 bg-white p-2.5 shadow-lg dark:border-slate-600 dark:bg-slate-800">
      <GripVertical size={16} className="mt-0.5 text-slate-400" />
      <span className="text-sm leading-snug">{card.title}</span>
    </div>
  );
}
