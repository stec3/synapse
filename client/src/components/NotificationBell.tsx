import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';

import { api } from '../lib/api';
import { descriviAttivita, quandoRelativo } from '../lib/activityText';
import type { Notification } from '../types';

/**
 * La posta in arrivo dentro l'app.
 *
 * Senza servizio di email le notifiche vivono qui: si scoprono aprendo
 * Synapse, non nella casella di posta. È una limitazione dichiarata, non un
 * dettaglio nascosto — e il motivo per cui l'elenco si ricarica da solo ogni
 * mezzo minuto invece di aspettare una ricarica della pagina.
 */

const INTERVALLO = 30_000;

export function NotificationBell() {
  const [notifiche, setNotifiche] = useState<Notification[]>([]);
  const [daLeggere, setDaLeggere] = useState(0);
  const [aperto, setAperto] = useState(false);
  const contenitore = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let attivo = true;

    async function carica() {
      try {
        const risposta = await api.getNotifications();
        if (!attivo) return;
        setNotifiche(risposta.notifications);
        setDaLeggere(risposta.unread);
      } catch {
        // Una notifica non arrivata non è un errore da mostrare in faccia a
        // nessuno: al prossimo giro ci riprova.
      }
    }

    void carica();
    // Un intervallo e non un WebSocket: le notifiche riguardano tutti i
    // workspace, mentre le stanze del tempo reale sono legate a una board sola.
    const timer = window.setInterval(carica, INTERVALLO);

    return () => {
      attivo = false;
      window.clearInterval(timer);
    };
  }, []);

  // Un clic fuori chiude il pannello: senza, resta aperto sopra il contenuto e
  // va chiuso ricliccando la campanella, che nessuno si aspetta.
  useEffect(() => {
    if (!aperto) return;

    function chiudi(evento: MouseEvent) {
      if (!contenitore.current?.contains(evento.target as Node)) setAperto(false);
    }

    document.addEventListener('mousedown', chiudi);
    return () => document.removeEventListener('mousedown', chiudi);
  }, [aperto]);

  async function apri() {
    setAperto((precedente) => !precedente);
    if (!aperto && daLeggere > 0) {
      setDaLeggere(0);
      await api.markNotificationsRead().catch(() => undefined);
    }
  }

  return (
    <div ref={contenitore} className="relative">
      <button
        onClick={() => void apri()}
        aria-label={daLeggere ? `Notifiche, ${daLeggere} da leggere` : 'Notifiche'}
        className="relative flex items-center text-slate-400 hover:text-slate-800 dark:hover:text-slate-100"
      >
        <Bell size={16} />
        {daLeggere > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold text-white">
            {daLeggere > 9 ? '9+' : daLeggere}
          </span>
        )}
      </button>

      {aperto && (
        <div className="absolute right-0 top-7 z-30 max-h-96 w-80 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900">
          {notifiche.length === 0 ? (
            <p className="p-3 text-sm text-slate-500">Nessuna notifica.</p>
          ) : (
            <ul className="flex flex-col">
              {notifiche.map((notifica) => (
                <li key={notifica.id}>
                  <Link
                    to={
                      notifica.activity.boardId
                        ? `/board/${notifica.activity.boardId}`
                        : `/workspace/${notifica.activity.workspaceId}`
                    }
                    onClick={() => setAperto(false)}
                    className={`block rounded-lg p-2.5 text-sm hover:bg-slate-50 dark:hover:bg-slate-800 ${
                      notifica.readAt ? '' : 'bg-slate-50 dark:bg-slate-800/60'
                    }`}
                  >
                    <p className="leading-snug">{descriviAttivita(notifica.activity)}</p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {notifica.activity.workspace.name} · {quandoRelativo(notifica.createdAt)}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
