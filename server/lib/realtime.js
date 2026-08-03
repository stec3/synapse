const { WebSocketServer } = require('ws');
const jwt = require('jsonwebtoken');
const cookie = require('cookie');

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

    room.delete(socket);
    // Le stanze vuote si rimuovono, altrimenti la mappa cresce per sempre con
    // una voce per ogni board mai aperta dall'avvio del server.
    if (room.size === 0) rooms.delete(socket.boardId);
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

async function userCanSeeBoard(userId, boardId) {
    const board = await prisma.board.findUnique({ where: { id: boardId } });
    if (!board) return false;

    const membership = await prisma.membership.findUnique({
        where: { userId_workspaceId: { userId, workspaceId: board.workspaceId } },
    });
    return Boolean(membership);
}

function attach(server) {
    // noServer: il WebSocket vive sullo stesso server HTTP e sulla stessa
    // porta dell'API, cosi' non c'e' un secondo indirizzo da configurare.
    const wss = new WebSocketServer({ noServer: true });

    server.on('upgrade', (request, socket, head) => {
        if (!request.url.startsWith('/ws')) return socket.destroy();

        // L'autenticazione passa dallo stesso cookie dell'API: una connessione
        // WebSocket aperta senza controlli sarebbe una porta di servizio che
        // scavalca tutti i permessi delle rotte HTTP.
        const cookies = cookie.parse(request.headers.cookie || '');
        const token = cookies[COOKIE_NAME];
        if (!token) return socket.destroy();

        let userId;
        try {
            userId = jwt.verify(token, SECRET).sub;
        } catch {
            return socket.destroy();
        }

        wss.handleUpgrade(request, socket, head, (ws) => {
            ws.userId = userId;
            wss.emit('connection', ws);
        });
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
                if (!(await userCanSeeBoard(socket.userId, message.boardId))) {
                    return socket.send(JSON.stringify({ event: 'error', payload: 'Accesso negato.' }));
                }
                leave(socket);
                join(message.boardId, socket);
                socket.send(JSON.stringify({ event: 'watching', payload: message.boardId }));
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
