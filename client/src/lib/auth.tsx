import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { api } from './api';
import type { User } from '../types';

/**
 * Chi sta usando l'app, per tutta l'app.
 *
 * L'identità non si tiene in `localStorage`: il token vive in un cookie
 * httpOnly che il JavaScript non può leggere, quindi l'unico modo di sapere se
 * la sessione è ancora valida è chiederlo al server. Si chiede una volta
 * all'avvio, e il risultato lo condivide un contesto invece di essere
 * ricaricato da ogni pagina.
 */

interface AuthValue {
  user: User | null;
  /** Falso finché non si sa se la sessione esiste: prima di allora non si può decidere cosa mostrare. */
  isReady: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    // Un 401 qui non è un errore da mostrare: è la risposta normale di chi non
    // ha ancora fatto accesso.
    api
      .me()
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setIsReady(true));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    setUser(await api.login({ email, password }));
  }, []);

  const register = useCallback(async (name: string, email: string, password: string) => {
    setUser(await api.register({ name, email, password }));
  }, []);

  const logout = useCallback(async () => {
    await api.logout();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, isReady, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const value = useContext(AuthContext);
  // Un contesto letto fuori dal suo provider vale `null` e fallirebbe più
  // avanti, con un errore che non dice dove sta il problema. Meglio qui.
  if (!value) throw new Error('useAuth va usato dentro <AuthProvider>');
  return value;
}
