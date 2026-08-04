import { useEffect, useState } from 'react';

import { api } from '../lib/api';
import { descriviAttivita, quandoRelativo } from '../lib/activityText';
import type { Activity } from '../types';

/** Cosa è successo nel workspace, dal più recente. */
export function ActivityFeed({ workspaceId }: { workspaceId: string }) {
  const [attivita, setAttivita] = useState<Activity[] | null>(null);

  useEffect(() => {
    api
      .getActivity(workspaceId)
      .then(setAttivita)
      // Il registro è un di più: se non arriva, la pagina deve restare usabile
      // invece di mostrare un errore al posto del workspace.
      .catch(() => setAttivita([]));
  }, [workspaceId]);

  if (!attivita) return null;

  return (
    <>
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Attività</h2>

      {attivita.length === 0 ? (
        <p className="mb-8 text-sm text-slate-500">Ancora niente da raccontare.</p>
      ) : (
        <ul className="mb-8 flex flex-col gap-1.5">
          {attivita.map((riga) => (
            <li key={riga.id} className="flex items-baseline gap-2 text-sm">
              <span className="flex-1 leading-snug">{descriviAttivita(riga)}</span>
              <span className="shrink-0 text-xs text-slate-400">{quandoRelativo(riga.createdAt)}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
