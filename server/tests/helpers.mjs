import http from 'node:http';
import { createRequire } from 'node:module';
import { WebSocket } from 'ws';

// DATABASE_URL e JWT_SECRET arrivano da vitest.config.js: qui sono gia'
// impostate, perche' la configurazione viene letta prima dei moduli di test.
//
// createRequire e non import: il server e' CommonJS, e un import ESM di un
// modulo CommonJS passa dall'interoperabilita' di Vite, che ne crea una
// seconda istanza. Le rotte fanno require('../lib/realtime'), quindi userebbero
// una mappa delle stanze diversa da quella agganciata qui: i messaggi
// partirebbero in una stanza e i test ascolterebbero nell'altra.
const require = createRequire(import.meta.url);

const app = require('../app.js');
const { attach } = require('../lib/realtime.js');

let server;
let base;

/** Avvia l'applicazione vera su una porta libera scelta dal sistema. */
export async function startServer() {
    server = http.createServer(app);
    attach(server);

    await new Promise((risolvi) => server.listen(0, risolvi));
    base = `http://127.0.0.1:${server.address().port}`;
    return base;
}

export async function stopServer() {
    await new Promise((risolvi) => server.close(risolvi));
}

/**
 * Un client che si ricorda il cookie di sessione, come farebbe un browser.
 *
 * Senza, ogni chiamata dopo l'accesso ripartirebbe da anonima e i test
 * dimostrerebbero soltanto che le rotte protette rispondono 401.
 */
export function creaClient() {
    let cookie = '';

    async function chiama(percorso, opzioni = {}) {
        const risposta = await fetch(base + '/api' + percorso, {
            ...opzioni,
            headers: {
                'Content-Type': 'application/json',
                ...(cookie ? { cookie } : {}),
                ...opzioni.headers,
            },
        });

        const impostati = risposta.headers.getSetCookie?.() ?? [];
        if (impostati.length) cookie = impostati.map((c) => c.split(';')[0]).join('; ');

        return {
            status: risposta.status,
            body: risposta.status === 204 ? null : await risposta.json().catch(() => null),
        };
    }

    chiama.cookie = () => cookie;
    return chiama;
}

/** Registra una persona nuova e restituisce il suo client gia' autenticato. */
export async function registra(nome, email, password = 'prova-locale-123') {
    const client = creaClient();
    const risposta = await client('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name: nome, email, password }),
    });
    return { client, utente: risposta.body, status: risposta.status };
}

export const url = () => base;

/**
 * Apre un WebSocket, si iscrive a una board e raccoglie quello che arriva.
 *
 * Aspetta la conferma 'watching' prima di restituire: un evento spedito subito
 * dopo l'apertura arriverebbe prima dell'iscrizione, e il test fallirebbe per
 * una questione di tempi invece che per un difetto vero.
 */
export function ascolta(cookie, boardId) {
    return new Promise((risolvi, rifiuta) => {
        const socket = new WebSocket(base.replace('http', 'ws') + '/ws', { headers: { cookie } });
        const ricevuti = [];

        socket.on('message', (dati) => ricevuti.push(JSON.parse(dati)));
        socket.on('open', () => socket.send(JSON.stringify({ action: 'watch', boardId })));
        socket.on('error', rifiuta);

        const controllo = setInterval(() => {
            if (ricevuti.some((m) => m.event === 'watching')) {
                clearInterval(controllo);
                risolvi({
                    socket,
                    ricevuti,
                    eventi: (nome) => ricevuti.filter((m) => m.event === nome),
                });
            }
        }, 25);

        setTimeout(() => {
            clearInterval(controllo);
            rifiuta(new Error('conferma "watching" mai arrivata'));
        }, 5000);
    });
}

export const attesa = (ms) => new Promise((r) => setTimeout(r, ms));

export const unico = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
