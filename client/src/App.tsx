import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { LogOut, ShieldCheck } from 'lucide-react';

import { useAuth } from './lib/auth';
import { NotificationBell } from './components/NotificationBell';
import { ThemeToggle } from './components/ThemeToggle';
import { AdminPage } from './pages/AdminPage';
import { BoardPage } from './pages/BoardPage';
import { InvitePage } from './pages/InvitePage';
import { LoginPage } from './pages/LoginPage';
import { WorkspacePage } from './pages/WorkspacePage';
import { WorkspacesPage } from './pages/WorkspacesPage';

/** Le pagine che richiedono un accesso: chi non ce l'ha viene mandato al modulo. */
function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, isReady } = useAuth();
  const location = useLocation();

  // Finché non si sa se la sessione esiste non si decide niente: mostrare il
  // modulo di accesso per un istante a chi è già dentro è un lampo fastidioso
  // a ogni ricarica di pagina.
  if (!isReady) return <p className="p-8 text-slate-500">Caricamento…</p>;

  if (!user) return <Navigate to="/accedi" state={{ from: location.pathname }} replace />;

  return <>{children}</>;
}

function TopBar() {
  const { user, logout } = useAuth();

  // Il tema si cambia anche da disconnessi: la pagina di accesso è la prima
  // che si vede, e costringerla al chiaro sarebbe una sberla in piena notte.
  if (!user) {
    return (
      <div className="flex justify-end p-3">
        <ThemeToggle />
      </div>
    );
  }

  return (
    <div className="flex items-center gap-4 border-b border-slate-200 bg-white px-6 py-2 text-sm dark:border-slate-700 dark:bg-slate-900">
      <Link to="/" className="font-semibold">
        Synapse
      </Link>
      <span className="flex-1" />
      {/* Il collegamento compare solo agli amministratori. Non è la
          protezione — quella è il 404 del server — ma non ha senso mostrare
          a tutti una porta che si apre a una persona sola. */}
      {user.isAdmin && (
        <Link
          to="/amministrazione"
          aria-label="Amministrazione"
          className="flex items-center text-slate-400 hover:text-slate-800 dark:hover:text-slate-100"
        >
          <ShieldCheck size={16} />
        </Link>
      )}
      <ThemeToggle />
      <NotificationBell />
      <span className="text-slate-500">{user.name}</span>
      <button
        onClick={() => void logout()}
        aria-label="Esci"
        className="flex items-center gap-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100"
      >
        <LogOut size={15} />
      </button>
    </div>
  );
}

export default function App() {
  return (
    <>
      <TopBar />

      <Routes>
        <Route path="/accedi" element={<LoginPage mode="login" />} />
        <Route path="/registrati" element={<LoginPage mode="register" />} />
        <Route path="/invito/:token" element={<InvitePage />} />

        <Route
          path="/"
          element={
            <RequireAuth>
              <WorkspacesPage />
            </RequireAuth>
          }
        />
        <Route
          path="/workspace/:workspaceId"
          element={
            <RequireAuth>
              <WorkspacePage />
            </RequireAuth>
          }
        />
        <Route
          path="/board/:boardId"
          element={
            <RequireAuth>
              <BoardPage />
            </RequireAuth>
          }
        />
        <Route
          path="/amministrazione"
          element={
            <RequireAuth>
              <AdminPage />
            </RequireAuth>
          }
        />

        {/* Un indirizzo sbagliato riporta alla home invece di lasciare una
            pagina bianca senza spiegazioni. */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
