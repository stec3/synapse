import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';

import { useAuth } from '../lib/auth';

/**
 * Accesso e registrazione nella stessa pagina.
 *
 * Due schermate separate raddoppierebbero il modulo, la gestione degli errori e
 * lo stato di attesa per guadagnare un solo campo di differenza.
 */
export function LoginPage({ mode }: { mode: 'login' | 'register' }) {
  const { user, login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  // Chi arriva qui da una pagina protetta ci torna dopo l'accesso, invece di
  // essere scaricato sulla home: è il caso di chi apre un link d'invito da
  // disconnesso.
  const next = (location.state as { from?: string } | null)?.from ?? '/';

  if (user) return <Navigate to={next} replace />;

  const isRegister = mode === 'register';

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setIsBusy(true);
    setError(null);

    try {
      if (isRegister) await register(name.trim(), email.trim(), password);
      else await login(email.trim(), password);
      navigate(next, { replace: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Errore sconosciuto');
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-sm flex-col justify-center p-6">
      <h1 className="text-2xl font-bold">Synapse</h1>
      <p className="mb-6 text-sm text-slate-500">
        {isRegister ? 'Crea un account per iniziare.' : 'Accedi per continuare.'}
      </p>

      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        {isRegister && (
          <label className="text-sm">
            Nome
            <input
              required
              autoFocus
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-slate-400 dark:border-slate-700 dark:bg-slate-800"
            />
          </label>
        )}

        <label className="text-sm">
          Email
          <input
            required
            type="email"
            autoFocus={!isRegister}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-slate-400 dark:border-slate-700 dark:bg-slate-800"
          />
        </label>

        <label className="text-sm">
          Password
          <input
            required
            type="password"
            // Il server ne pretende almeno otto: dirlo qui evita un errore di
            // ritorno per una regola che si poteva mostrare prima.
            minLength={8}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-slate-400 dark:border-slate-700 dark:bg-slate-800"
          />
        </label>

        {error && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>}

        <button
          type="submit"
          disabled={isBusy}
          className="mt-2 rounded-lg bg-slate-800 px-3 py-2 text-white hover:bg-slate-700 disabled:opacity-50 dark:bg-slate-700"
        >
          {isBusy ? 'Attendi…' : isRegister ? 'Crea account' : 'Accedi'}
        </button>
      </form>

      <p className="mt-4 text-center text-sm text-slate-500">
        {isRegister ? (
          <>
            Hai già un account?{' '}
            <Link to="/accedi" state={{ from: next }} className="text-slate-800 underline">
              Accedi
            </Link>
          </>
        ) : (
          <>
            Non hai un account?{' '}
            <Link to="/registrati" state={{ from: next }} className="text-slate-800 underline">
              Registrati
            </Link>
          </>
        )}
      </p>
    </div>
  );
}
