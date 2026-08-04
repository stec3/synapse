import { useEffect, useRef } from 'react';

/**
 * Ascolta i cambiamenti fatti dagli altri sulla board aperta.
 *
 * Il server manda `{ event, payload }` a chi guarda quella board, escluso chi
 * ha fatto la modifica. L'autenticazione passa dallo stesso cookie dell'API:
 * il browser lo allega da solo all'handshake, quindi qui non c'è nessun token
 * da gestire.
 */

export interface ServerEvent {
  event: string;
  payload: unknown;
}

const RETRY_DELAY = 3000;

export function useBoardSocket(boardId: string | undefined, onEvent: (message: ServerEvent) => void) {
  // La callback cambia a ogni render, perché è una funzione nuova ogni volta.
  // Tenerla in un ref invece che tra le dipendenze evita di chiudere e
  // riaprire la connessione a ogni singolo aggiornamento dello schermo.
  const handler = useRef(onEvent);
  handler.current = onEvent;

  useEffect(() => {
    if (!boardId) return;

    let socket: WebSocket | null = null;
    let retryTimer: number | undefined;
    // In StrictMode React monta, smonta e rimonta ogni effetto: senza questa
    // guardia la connessione chiusa durante lo smontaggio verrebbe riaperta
    // dal timer di riconnessione, lasciandone una orfana.
    let closed = false;

    function connect() {
      if (closed) return;

      // wss quando la pagina è servita in https, altrimenti ws: mescolarli fa
      // rifiutare la connessione al browser.
      const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
      socket = new WebSocket(`${scheme}://${location.host}/ws`);

      socket.onopen = () => {
        socket?.send(JSON.stringify({ action: 'watch', boardId }));
      };

      socket.onmessage = (message) => {
        try {
          handler.current(JSON.parse(message.data) as ServerEvent);
        } catch {
          // Un messaggio malformato si ignora: non è un motivo per far cadere
          // la pagina di chi lo riceve.
        }
      };

      socket.onclose = () => {
        if (closed) return;
        // Il server riavviato in sviluppo, o la rete che salta: si riprova,
        // altrimenti la board resta muta finché non si ricarica a mano.
        retryTimer = window.setTimeout(connect, RETRY_DELAY);
      };

      // Senza questo, un errore di rete stampa un'eccezione non gestita in
      // console a ogni disconnessione.
      socket.onerror = () => socket?.close();
    }

    connect();

    return () => {
      closed = true;
      window.clearTimeout(retryTimer);
      socket?.close();
    };
  }, [boardId]);
}
