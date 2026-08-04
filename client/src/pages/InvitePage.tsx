import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';

import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import type { InvitationPreview } from '../types';

/**
 * La pagina che si apre con il link d'invito.
 *
 * Il riepilogo si può leggere da disconnessi — è la rotta pubblica del server —
 * mentre accettare richiede di aver fatto accesso, perché l'invito è nominativo
 * e va confrontato con l'email di chi sta accettando.
 */
export function InvitePage() {
  const { token } = useParams<{ token: string }>();
  const { user, isReady } = useAuth();
  const navigate = useNavigate();

  const [preview, setPreview] = useState<InvitationPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    if (!token) return;
    api
      .previewInvitation(token)
      .then(setPreview)
      .catch((caught: Error) => setError(caught.message));
  }, [token]);

  if (!isReady) return <p className="p-8 text-slate-500">Caricamento…</p>;

  // Chi non ha ancora un account passa dall'accesso e torna qui: senza il
  // `from`, dopo la registrazione si ritroverebbe sulla home senza capire che
  // fine ha fatto l'invito.
  if (!user) return <Navigate to="/accedi" state={{ from: `/invito/${token}` }} replace />;

  if (error) {
    return (
      <div className="mx-auto max-w-sm p-8 text-center">
        <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>
        <button onClick={() => navigate('/')} className="rounded-lg bg-slate-800 px-3 py-2 text-sm text-white dark:bg-slate-700">
          Vai ai tuoi workspace
        </button>
      </div>
    );
  }

  if (!preview) return <p className="p-8 text-slate-500">Caricamento…</p>;

  // L'invito è per un indirizzo preciso: dirlo prima evita di far premere un
  // pulsante che risponderebbe soltanto "questo invito è per un altro".
  const isForMe = preview.email === user.email.toLowerCase();

  async function accept() {
    if (!token) return;
    setIsBusy(true);
    try {
      await api.acceptInvitation(token);
      navigate(`/workspace/${preview!.workspace.id}`, { replace: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Errore sconosciuto');
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-sm flex-col justify-center p-6 text-center">
      <h1 className="text-xl font-bold">Invito a {preview.workspace.name}</h1>
      <p className="mt-2 text-sm text-slate-600">
        {preview.invitedBy} ti ha invitato come <strong>{preview.role}</strong>.
      </p>

      {isForMe ? (
        <button
          onClick={() => void accept()}
          disabled={isBusy}
          className="mt-6 rounded-lg bg-slate-800 px-3 py-2 text-white hover:bg-slate-700 disabled:opacity-50 dark:bg-slate-700"
        >
          {isBusy ? 'Attendi…' : 'Accetta l’invito'}
        </button>
      ) : (
        <p className="mt-6 rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">
          Questo invito è per <strong>{preview.email}</strong>, ma hai fatto accesso come{' '}
          <strong>{user.email}</strong>. Esci e rientra con l’indirizzo giusto.
        </p>
      )}
    </div>
  );
}
