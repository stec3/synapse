import type { Activity } from '../types';

/**
 * Da riga di registro a frase italiana.
 *
 * La traduzione sta qui e non nei componenti perché feed e notifiche mostrano
 * le stesse righe: scriverla due volte significherebbe, prima o poi, avere due
 * versioni diverse della stessa frase.
 */

const FRASI: Record<string, (attivita: Activity) => string> = {
  'board:created': (a) => `ha creato la board “${a.targetTitle}”`,
  'list:created': (a) => `ha aggiunto la lista “${a.targetTitle}”`,
  'list:deleted': (a) => `ha eliminato la lista “${a.targetTitle}”`,
  'card:created': (a) => `ha creato “${a.targetTitle}” in ${a.detail}`,
  'card:moved': (a) => `ha spostato “${a.targetTitle}” in ${a.detail}`,
  'card:deleted': (a) => `ha eliminato “${a.targetTitle}”`,
  'comment:created': (a) => `ha commentato “${a.targetTitle}”: ${a.detail}`,
  'member:joined': (a) => `${a.targetTitle} è entrato nel workspace come ${a.detail}`,
  'member:role': (a) => `ha reso ${a.targetTitle} ${a.detail}`,
};

export function descriviAttivita(attivita: Activity): string {
  // Un'azione che non conosco non deve produrre una riga vuota: meglio il nome
  // grezzo dell'evento che il silenzio, così un evento nuovo si nota subito.
  const frase = FRASI[attivita.action]?.(attivita) ?? `${attivita.action} — ${attivita.targetTitle}`;

  // member:joined racconta già chi è entrato: anteporre l'attore direbbe
  // "Bruno Bruno è entrato".
  return attivita.action === 'member:joined' ? frase : `${attivita.actor.name} ${frase}`;
}

/** "3 minuti fa", "ieri": una data intera per ogni riga sarebbe illeggibile. */
export function quandoRelativo(iso: string): string {
  const secondi = Math.round((Date.now() - new Date(iso).getTime()) / 1000);

  if (secondi < 60) return 'adesso';
  if (secondi < 3600) return `${Math.floor(secondi / 60)} min fa`;
  if (secondi < 86400) return `${Math.floor(secondi / 3600)} h fa`;
  if (secondi < 172800) return 'ieri';

  return new Date(iso).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
}
