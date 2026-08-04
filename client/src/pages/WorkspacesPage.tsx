import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { LayoutGrid, Plus, Users } from 'lucide-react';

import { api } from '../lib/api';
import type { Workspace } from '../types';

/** L'elenco dei workspace di cui faccio parte, con il mio ruolo in ciascuno. */
export function WorkspacesPage() {
  const [workspaces, setWorkspaces] = useState<Workspace[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    api
      .getWorkspaces()
      .then(setWorkspaces)
      .catch((caught: Error) => setError(caught.message));
  }, []);

  async function create() {
    const name = draft.trim();
    if (!name) return;

    setIsCreating(true);
    try {
      const workspace = await api.createWorkspace(name);
      setWorkspaces((previous) => [...(previous ?? []), workspace]);
      setDraft('');
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Errore sconosciuto');
    } finally {
      setIsCreating(false);
    }
  }

  if (!workspaces) {
    return <p className="p-8 text-slate-500">{error ?? 'Caricamento…'}</p>;
  }

  return (
    <div className="mx-auto max-w-3xl p-6">
      <h1 className="mb-1 text-2xl font-bold">I tuoi workspace</h1>
      <p className="mb-6 text-sm text-slate-500">
        Un workspace raccoglie board e persone. Il ruolo che hai qui decide cosa puoi farci dentro.
      </p>

      {error && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>}

      <ul className="mb-6 flex flex-col gap-2">
        {workspaces.map((workspace) => (
          <li key={workspace.id}>
            <Link
              to={`/workspace/${workspace.id}`}
              className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-900"
            >
              <span className="flex-1 font-semibold">{workspace.name}</span>
              <span className="flex items-center gap-1 text-sm text-slate-500">
                <LayoutGrid size={15} /> {workspace._count.boards}
              </span>
              <span className="flex items-center gap-1 text-sm text-slate-500">
                <Users size={15} /> {workspace._count.members}
              </span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {workspace.role}
              </span>
            </Link>
          </li>
        ))}
      </ul>

      {workspaces.length === 0 && (
        <p className="mb-6 rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700">
          Non fai ancora parte di nessun workspace. Creane uno, o fatti invitare.
        </p>
      )}

      <div className="flex gap-2">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => event.key === 'Enter' && void create()}
          placeholder="Nome del nuovo workspace"
          className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400 dark:border-slate-700 dark:bg-slate-800"
        />
        <button
          onClick={() => void create()}
          disabled={isCreating || !draft.trim()}
          className="flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-2 text-sm text-white hover:bg-slate-700 disabled:opacity-50 dark:bg-slate-700"
        >
          <Plus size={16} /> Crea
        </button>
      </div>
    </div>
  );
}
