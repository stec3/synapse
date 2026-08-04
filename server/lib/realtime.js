const { WebSocketServer } = require('ws');
const jwt = require('jsonwebtoken');
// In cookie 2.x la funzione si chiama parseCookie: il vecchio cookie.parse non
// esiste piu' e chiamarlo faceva cadere il processo al primo handshake.
const { parseCookie } = require('cookie');

const prisma = require('../db');
const { COOKIE_NAME } = require('./auth');

/**
 * Sincronia in tempo reale tra i client.
 *
 * Ogni connessione dichiara quale board sta guardando; quando qualcuno modifica
 * quella board, il cambiamento viene spedito a tutti gli altri che la stanno
 * guardando. Il mittente e' escluso: ha gia' aggiornato il proprio schermo in
 * modo ottimistico, e rimandargli il suo stesso cambiamento lo farebbe
 * sfarfallare.
 *
 * Perche' WebSocket e non "ricarica ogni due secondi": il polling manda
 * richieste anche quando non cambia niente, e quando cambia qualcosa arriva
 * comunque in ritardo. Qui il server parla solo quando ha qualcosa da dire.
 */

const SECRET = process.env.JWT_SECRET || 'sviluppo-non-usare-in-produzione';

// boardId -> Set di connessioni che stanno guardando quella board
const rooms = new Map();

function join(boardId, socket) {
    if (!rooms.has(boardId)) rooms.set(boardId, new Set());
    rooms.get(boardId).add(socket);
    socket.boardId = boardId;
}

function leave(socket) {
    const room = rooms.get(socket.boardId);
    if (!room) return;

    const boardId = socket.boardId;
    room.delete(socket);
    // Le stanze vuote si rimuovono, altrimenti la mappa cresce per sempre con
    // una voce per ogni board mai aperta dall'avvio del server.
    if (room.size === 0) rooms.delete(boardId);
    else announcePresence(boardId);
}

/**
 * Chi sta guardando questa board, adesso.
 *
 * Si conta per persona e non per connessione: chi ha la stessa board aperta in
 * tre schede e' una persona sola, e vederla comparire tre volte nell'elenco
 * sarebbe solo confusione.
 */
function presence(boardId) {
    const room = rooms.get(boardId);
    if (!room) return [];

    const persone = new Map();
    for (const socket of room) {
        if (socket.userId) persone.set(socket.userId, { id: socket.userId, name: socket.userName });
    }
    return [...persone.values()];
}

/** Manda a tutta la stanza l'elenco aggiornato di chi c'e'. */
function announcePresence(boardId) {
    const room = rooms.get(boardId);
    if (!room) return;

    const message = JSON.stringify({ event: 'presence', payload: presence(boardId) });
    for (const socket of room) {
        if (socket.readyState === 1) socket.send(message);
    }
}

/**
 * Manda un evento a tutti quelli che guardano una board, tranne il mittente.
 * Viene chiamata dalle rotte dopo ogni scrittura andata a buon fine.
 */
function broadcast(boardId, event, payload, exceptUserId = null) {
    const room = rooms.get(boardId);
    if (!room) return;

    const message = JSON.stringify({ event, payload });

    for (const socket of room) {
        if (socket.userId === exceptUserId) continue;
        // readyState 1 = OPEN. Scrivere su una connessione che si sta
        // chiudendo solleva un'eccezione che ucciderebbe la richiesta HTTP
        // in corso, che con la sincronia non c'entra niente.
        if (socket.readyState === 1) socket.send(message);
    }
}

/**
 * Se questa persona puo' guardare questa board, e come si chiama.
 *
 * Il nome si prende qui e non alla stretta di mano perche' e' qui che serve,
 * per l'elenco dei presenti: una connessione che non guarda nessuna board non
 * ha bisogno di essere nominata.
 */
async function resolveWatcher(userId, boardId) {
    const board = await prisma.board.findUnique({ where: { id: boardId } });
    if (!board) return null;

    const membership = await prisma.membership.findUnique({
        where: { userId_workspaceId: { userId, workspaceId: board.workspaceId } },
    });
    if (!membership) return null;

    const user = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });
    return { name: user?.name ?? 'Sconosciuto' };
}

function attach(server) {
    // noServer: il WebSocket vive sullo stesso server HTTP e sulla stessa
    // porta dell'API, cosi' non c'e' un secondo indirizzo da configurare.
    const wss = new WebSocketServer({ noServer: true });

    // Tutto il gestore sta dentro un try: 'upgrade' non e' una richiesta
    // Express, quindi nessun middleware di errore lo protegge e un'eccezione
    // qui dentro fa cadere il processo intero. Una stretta di mano andata male
    // deve chiudere quella connessione, non il server.
    server.on('upgrade', (request, socket, head) => {
        try {
            if (!request.url.startsWith('/ws')) return socket.destroy();

            // L'autenticazione passa dallo stesso cookie dell'API: una
            // connessione WebSocket aperta senza controlli sarebbe una porta di
            // servizio che scavalca tutti i permessi delle rotte HTTP.
            const cookies = parseCookie(request.headers.cookie || '');
            const token = cookies[COOKIE_NAME];
            if (!token) return socket.destroy();

            const { sub: userId } = jwt.verify(token, SECRET);

            wss.handleUpgrade(request, socket, head, (ws) => {
                ws.userId = userId;
                wss.emit('connection', ws);
            });
        } catch {
            // Token scaduto, manomesso, o qualunque altro guaio: si chiude
            // questa connessione e il server resta in piedi.
            socket.destroy();
        }
    });

    wss.on('connection', (socket) => {
        socket.on('message', async (raw) => {
            let message;
            try {
                message = JSON.parse(raw);
            } catch {
                return;         // messaggio non valido: si ignora, non si cade
            }

            if (message.action === 'watch' && message.boardId) {
                // Il permesso si ricontrolla qui: senza, chiunque abbia un
                // account potrebbe mettersi in ascolto della board di un altro
                // workspace conoscendone l'id.
                const watcher = await resolveWatcher(socket.userId, message.boardId);
                if (!watcher) {
                    return socket.send(JSON.stringify({ event: 'error', payload: 'Accesso negato.' }));
                }

                leave(socket);
                socket.userName = watcher.name;
                join(message.boardId, socket);

                socket.send(JSON.stringify({ event: 'watching', payload: message.boardId }));
                // L'annuncio va a tutta la stanza, compreso chi e' appena
                // entrato: e' cosi' che il nuovo arrivato scopre chi c'era gia'.
                announcePresence(message.boardId);
            }
        });

        socket.on('close', () => leave(socket));
        // Senza questo, un errore di rete su una connessione fa cadere il
        // processo intero: 'error' non gestito su un EventEmitter viene
        // rilanciato come eccezione.
        socket.on('error', () => leave(socket));
    });

    return wss;
}

module.exports = { attach, broadcast };
