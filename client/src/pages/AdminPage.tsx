import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ban, RotateCcw, Trash2 } from 'lucide-react';

import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { quandoRelativo } from '../lib/activityText';
import type { AdminOverview } from '../types';

/**
 * L'area di chi gestisce l'istanza.
 *
 * Il server risponde 404 a chi non è amministratore, quindi questa pagina non
 * è una porta chiusa a chiave con la chiave sotto lo zerbino: chi ci arriva
 * scrivendo l'indirizzo a mano non ottiene dati, ottiene un errore.
 */
export function AdminPage() {
  const { user } = useAuth();
  const [dati, setDati] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  const carica = useCallback(async () => {
    try {
      setDati(await api.getAdminOverview());
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Errore sconosciuto');
    }
  }, []);

  useEffect(() => {
    void carica();
  }, [carica]);

  async function agisci(azione: () => Promise<unknown>) {
    try {
      await azione();
      await carica();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Errore sconosciuto');
    }
  }

  if (!dati) {
    return <p className="p-8 text-slate-500">{error ?? 'Caricamento…'}</p>;
  }

  const { totali } = dati;

  return (
    <div className="mx-auto max-w-4xl p-6">
      <Link to="/" className="text-sm text-slate-500 hover:underline">
        ← Torna ai workspace
      </Link>

      <h1 className="mb-1 mt-2 text-2xl font-bold">Amministrazione</h1>
      <p className="mb-6 text-sm text-slate-500">
        Tutto quello che c'è su questa istanza. Il grado di amministratore si assegna solo da riga
        di comando: <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">npm run admin -- promuovi email</code>
      </p>

      {error && (
        <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {error}
        </p>
      )}

      {/* --- Numeri --------------------------------------------------------- */}

      <dl className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ['Utenti', totali.utenti],
          ['Sospesi', totali.sospesi],
          ['Workspace', totali.workspaces],
          ['Board', totali.board],
          ['Liste', totali.list],
          ['Card', totali.card],
          ['Commenti', totali.comment],
        ].map(([etichetta, valore]) => (
          <div
            key={etichetta}
            className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900"
          >
            <dt className="text-xs uppercase tracking-wide text-slate-500">{etichetta}</dt>
            <dd className="text-xl font-semibold">{valore}</dd>
          </div>
        ))}
      </dl>

      {/* --- Utenti --------------------------------------------------------- */}

      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Utenti</h2>

      <div className="mb-8 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="py-2 pr-3 font-medium">Nome</th>
              <th className="py-2 pr-3 font-medium">Email</th>
              <th className="py-2 pr-3 font-medium">Workspace</th>
              <th className="py-2 pr-3 font-medium">Iscritto</th>
              <th className="py-2 font-medium">Azioni</th>
            </tr>
          </thead>
          <tbody>
            {dati.utenti.map((utente) => {
              const sonoIo = utente.id === user?.id;
              // Le stesse due regole del server: non ci si amministra da soli e
              // gli amministratori si gestiscono da riga di comando.
              const intoccabile = sonoIo || utente.isAdmin;

              return (
                <tr key={utente.id} className="border-t border-slate-200 dark:border-slate-700">
                  <td className="py-2 pr-3">
                    {utente.name}
                    {utente.isAdmin && (
                      <span className="ml-1.5 rounded-full bg-slate-800 px-1.5 py-0.5 text-[10px] uppercase text-white dark:bg-slate-600">
                        admin
                      </span>
                    )}
                    {utente.disabledAt && (
                      <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] uppercase text-amber-800 dark:bg-amber-950 dark:text-amber-200">
                        sospeso
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-3 text-slate-500">{utente.email}</td>
                  <td className="py-2 pr-3 text-slate-500">{utente._count.memberships}</td>
                  <td className="py-2 pr-3 text-slate-500">{quandoRelativo(utente.createdAt)}</td>
                  <td className="py-2">
                    {intoccabile ? (
                      <span className="text-xs text-slate-400">{sonoIo ? 'sei tu' : 'da terminale'}</span>
                    ) : (
                      <div className="flex items-center gap-3">
                        <button
                          onClick={() =>
                            void agisci(() => api.setUserSuspended(utente.id, !utente.disabledAt))
                          }
                          className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                        >
                          {utente.disabledAt ? <RotateCcw size={13} /> : <Ban size={13} />}
                          {utente.disabledAt ? 'Riattiva' : 'Sospendi'}
                        </button>

                        <button
                          onClick={() => {
                            // Eliminare un account porta via i suoi commenti e i
                            // workspace di cui era l'unico owner: è irreversibile
                            // e merita una domanda.
                            if (!confirm(`Eliminare ${utente.email} e tutto ciò che dipende da lui?`)) return;
                            void agisci(() => api.deleteUser(utente.id));
                          }}
                          className="flex items-center gap-1 text-xs text-slate-400 hover:text-red-500"
                        >
                          <Trash2 size={13} /> Elimina
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* --- Workspace ------------------------------------------------------ */}

      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Workspace</h2>

      {dati.workspaces.length === 0 ? (
        <p className="text-sm text-slate-500">Nessun workspace.</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {dati.workspaces.map((workspace) => (
            <li
              key={workspace.id}
              className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900"
            >
              <span className="flex-1 font-medium">{workspace.name}</span>
              <span className="text-xs text-slate-500">
                {workspace.members.map((m) => m.user.name).join(', ') || 'senza owner'}
              </span>
              <span className="text-xs text-slate-500">
                {workspace._count.members} {workspace._count.members === 1 ? 'membro' : 'membri'} ·{' '}
                {workspace._count.boards} board
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
