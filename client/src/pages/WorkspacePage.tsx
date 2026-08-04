import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Copy, LayoutGrid, LogOut, Plus, Trash2 } from 'lucide-react';

import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { ROLES, can, canAssignRole } from '../lib/roles';
import { ActivityFeed } from '../components/ActivityFeed';
import type { Invitation, Role, WorkspaceDetail } from '../types';

/** Un workspace: le sue board, le persone che ne fanno parte, gli inviti aperti. */
export function WorkspacePage() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [workspace, setWorkspace] = useState<WorkspaceDetail | null>(null);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [boardDraft, setBoardDraft] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<Role>('member');

  const role = workspace?.role;

  const load = useCallback(async () => {
    if (!workspaceId) return;
    try {
      const detail = await api.getWorkspace(workspaceId);
      setWorkspace(detail);
      // Gli inviti li vede solo chi può crearne: chiederli da member o viewer
      // tornerebbe 403 e riempirebbe lo schermo di un errore inutile.
      if (can(detail.role, 'member:invite')) {
        setInvitations(await api.getInvitations(workspaceId));
      }
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Errore sconosciuto');
    }
  }, [workspaceId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: () => Promise<unknown>) {
    try {
      await action();
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Errore sconosciuto');
    }
  }

  if (!workspace || !workspaceId) {
    return <p className="p-8 text-slate-500">{error ?? 'Caricamento…'}</p>;
  }

  return (
    <div className="mx-auto max-w-3xl p-6">
      <Link to="/" className="text-sm text-slate-500 hover:underline">
        ← Tutti i workspace
      </Link>

      <header className="mb-6 mt-2 flex items-center gap-3">
        <h1 className="flex-1 text-2xl font-bold">{workspace.name}</h1>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">{role}</span>
      </header>

      {error && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>}

      {/* --- Board --------------------------------------------------------- */}

      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Board</h2>

      <ul className="mb-3 flex flex-col gap-2">
        {workspace.boards.map((board) => (
          <li key={board.id}>
            <Link
              to={`/board/${board.id}`}
              className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-900"
            >
              <LayoutGrid size={16} className="text-slate-400" />
              <span className="flex-1 text-sm font-medium">{board.title}</span>
            </Link>
          </li>
        ))}
      </ul>

      {can(role, 'board:create') && (
        <div className="mb-8 flex gap-2">
          <input
            value={boardDraft}
            onChange={(event) => setBoardDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || !boardDraft.trim()) return;
              const title = boardDraft.trim();
              setBoardDraft('');
              void run(async () => {
                const board = await api.createBoard(workspaceId, title);
                setWorkspace((previous) =>
                  previous ? { ...previous, boards: [...previous.boards, board] } : previous,
                );
              });
            }}
            placeholder="Titolo della nuova board"
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400 dark:border-slate-700 dark:bg-slate-800"
          />
          <button
            onClick={() => {
              const title = boardDraft.trim();
              if (!title) return;
              setBoardDraft('');
              void run(async () => {
                const board = await api.createBoard(workspaceId, title);
                setWorkspace((previous) =>
                  previous ? { ...previous, boards: [...previous.boards, board] } : previous,
                );
              });
            }}
            className="flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-2 text-sm text-white hover:bg-slate-700 dark:bg-slate-700"
          >
            <Plus size={16} /> Crea
          </button>
        </div>
      )}

      {/* --- Membri -------------------------------------------------------- */}

      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
        Membri ({workspace.members.length})
      </h2>

      <ul className="mb-8 flex flex-col gap-1">
        {workspace.members.map((member) => {
          const isMe = member.user.id === user?.id;
          // Il server rifiuta di cambiare il proprio ruolo e quello di chi è di
          // grado pari o superiore: le stesse due regole, qui, per non mostrare
          // un menù che darebbe solo errori.
          const editable =
            can(role, 'member:role') && !isMe && role !== undefined && canAssignRole(role, member.role);

          return (
            <li
              key={member.id}
              className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900"
            >
              <div className="flex-1">
                <p className="text-sm font-medium">
                  {member.user.name}
                  {isMe && <span className="ml-1.5 text-xs text-slate-400">(tu)</span>}
                </p>
                <p className="text-xs text-slate-500">{member.user.email}</p>
              </div>

              {editable ? (
                <select
                  value={member.role}
                  onChange={(event) => {
                    const next = event.target.value as Role;
                    void run(async () => {
                      await api.changeMemberRole(workspaceId, member.user.id, next);
                      await load();
                    });
                  }}
                  className="rounded-lg border border-slate-300 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  {ROLES.filter((candidate) => canAssignRole(role, candidate)).map((candidate) => (
                    <option key={candidate} value={candidate}>
                      {candidate}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {member.role}
                </span>
              )}

              {editable && can(role, 'member:remove') && (
                <button
                  onClick={() =>
                    void run(async () => {
                      await api.removeMember(workspaceId, member.user.id);
                      await load();
                    })
                  }
                  aria-label={`Rimuovi ${member.user.name}`}
                  className="text-slate-300 hover:text-red-500"
                >
                  <Trash2 size={15} />
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {/* --- Inviti -------------------------------------------------------- */}

      {can(role, 'member:invite') && (
        <>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
            Inviti aperti
          </h2>

          <ul className="mb-3 flex flex-col gap-1">
            {invitations.map((invitation) => (
              <li
                key={invitation.id}
                className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900"
              >
                <div className="flex-1">
                  <p className="text-sm">{invitation.email}</p>
                  <p className="text-xs text-slate-500">
                    come {invitation.role} · scade il{' '}
                    {new Date(invitation.expiresAt).toLocaleDateString('it-IT')}
                  </p>
                </div>

                {/* Senza servizio di posta il link si consegna a mano: il
                    pulsante lo mette negli appunti invece di far finta che
                    sia partita una email. */}
                <button
                  onClick={() =>
                    void navigator.clipboard.writeText(
                      `${location.origin}/invito/${invitation.token}`,
                    )
                  }
                  aria-label="Copia il link d'invito"
                  className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800"
                >
                  <Copy size={14} /> Copia link
                </button>

                <button
                  onClick={() =>
                    void run(async () => {
                      await api.revokeInvitation(workspaceId, invitation.id);
                      setInvitations((previous) =>
                        previous.filter((item) => item.id !== invitation.id),
                      );
                    })
                  }
                  aria-label={`Revoca l'invito di ${invitation.email}`}
                  className="text-slate-300 hover:text-red-500"
                >
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>

          {invitations.length === 0 && (
            <p className="mb-3 text-sm text-slate-500">Nessun invito in sospeso.</p>
          )}

          <div className="mb-8 flex gap-2">
            <input
              type="email"
              value={inviteEmail}
              onChange={(event) => setInviteEmail(event.target.value)}
              placeholder="email@esempio.it"
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400 dark:border-slate-700 dark:bg-slate-800"
            />
            <select
              value={inviteRole}
              onChange={(event) => setInviteRole(event.target.value as Role)}
              className="rounded-lg border border-slate-300 px-2 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              {ROLES.filter((candidate) => role && canAssignRole(role, candidate)).map((candidate) => (
                <option key={candidate} value={candidate}>
                  {candidate}
                </option>
              ))}
            </select>
            <button
              onClick={() => {
                const email = inviteEmail.trim();
                if (!email) return;
                void run(async () => {
                  const invitation = await api.createInvitation(workspaceId, email, inviteRole);
                  setInvitations((previous) => [invitation, ...previous]);
                  setInviteEmail('');
                });
              }}
              className="rounded-lg bg-slate-800 px-3 py-2 text-sm text-white hover:bg-slate-700 dark:bg-slate-700"
            >
              Invita
            </button>
          </div>
        </>
      )}

      {/* --- Attività ------------------------------------------------------ */}

      <ActivityFeed workspaceId={workspaceId} />

      {/* --- Uscita e cancellazione ---------------------------------------- */}

      <div className="flex gap-3 border-t border-slate-200 pt-4 dark:border-slate-700">
        <button
          onClick={() =>
            void run(async () => {
              await api.leaveWorkspace(workspaceId);
              navigate('/');
            })
          }
          className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800"
        >
          <LogOut size={15} /> Abbandona il workspace
        </button>

        {can(role, 'workspace:delete') && (
          <button
            onClick={() => {
              // Cancellare un workspace porta via board, liste e card di tutti
              // i membri: è l'unica azione dell'app che merita una conferma.
              if (!confirm(`Eliminare "${workspace.name}" e tutto il suo contenuto?`)) return;
              void run(async () => {
                await api.deleteWorkspace(workspaceId);
                navigate('/');
              });
            }}
            className="flex items-center gap-1.5 text-sm text-red-600 hover:text-red-700"
          >
            <Trash2 size={15} /> Elimina il workspace
          </button>
        )}
      </div>
    </div>
  );
}
