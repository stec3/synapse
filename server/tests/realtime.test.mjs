import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { WebSocket } from 'ws';
import { startServer, stopServer, registra, ascolta, attesa, unico } from './helpers.mjs';

let base;
beforeAll(async () => {
    base = await startServer();
});
afterAll(stopServer);

/** Owner e un member nello stesso workspace, con la board pronta. */
async function coppia() {
    const marca = unico();
    const emailAltro = `altro-${marca}@prova.test`;

    const { client: uno } = await registra('Uno', `uno-${marca}@prova.test`);
    const { client: due } = await registra('Due', emailAltro);

    const workspace = (await uno('/workspaces', {
        method: 'POST',
        body: JSON.stringify({ name: 'Tempo reale' }),
    })).body;

    const invito = (await uno(`/workspaces/${workspace.id}/invitations`, {
        method: 'POST',
        body: JSON.stringify({ email: emailAltro, role: 'member' }),
    })).body;
    await due(`/invitations/${invito.token}/accept`, { method: 'POST' });

    const board = (await uno(`/workspaces/${workspace.id}`)).body.boards[0];
    const lista = (await uno(`/boards/${board.id}`)).body.lists[0];

    return { uno, due, workspace, board, lista };
}

describe('sincronia in tempo reale', () => {
    it('una modifica arriva agli altri e non a chi l\'ha fatta', async () => {
        const { uno, due, board, lista } = await coppia();

        const cookieUno = uno.cookie();
        const cookieDue = due.cookie();
        const ascoltoUno = await ascolta(cookieUno, board.id);
        const ascoltoDue = await ascolta(cookieDue, board.id);

        await uno('/cards', {
            method: 'POST',
            body: JSON.stringify({ listId: lista.id, title: 'Card di Uno' }),
        });
        await attesa(300);

        const arrivata = ascoltoDue.eventi('card:created')[0];
        expect(arrivata).toBeDefined();
        expect(arrivata.payload.title).toBe('Card di Uno');

        // Chi ha scritto ha gia' aggiornato il proprio schermo: rimandargli il
        // suo stesso cambiamento lo farebbe sfarfallare.
        expect(ascoltoUno.eventi('card:created')).toHaveLength(0);

        ascoltoUno.socket.close();
        ascoltoDue.socket.close();
    });

    it('chi non e\' membro non puo\' mettersi in ascolto della board', async () => {
        const { board } = await coppia();
        const { client: estraneo } = await registra('Estraneo', `fuori-${unico()}@prova.test`);

        const socket = new WebSocket(base.replace('http', 'ws') + '/ws', {
            headers: { cookie: estraneo.cookie() },
        });

        const risposta = await new Promise((risolvi) => {
            socket.on('open', () => socket.send(JSON.stringify({ action: 'watch', boardId: board.id })));
            socket.on('message', (dati) => risolvi(JSON.parse(dati)));
            setTimeout(() => risolvi(null), 3000);
        });

        expect(risposta?.event).toBe('error');
        socket.close();
    });

    it('senza cookie la connessione viene chiusa', async () => {
        const socket = new WebSocket(base.replace('http', 'ws') + '/ws');

        const esito = await new Promise((risolvi) => {
            socket.on('open', () => risolvi('aperta'));
            socket.on('error', () => risolvi('rifiutata'));
            socket.on('close', () => risolvi('rifiutata'));
            setTimeout(() => risolvi('nessuna risposta'), 3000);
        });

        expect(esito).toBe('rifiutata');
    });

    it('la presenza elenca chi sta guardando la board', async () => {
        const { uno, due, board } = await coppia();

        const ascoltoUno = await ascolta(uno.cookie(), board.id);
        const ascoltoDue = await ascolta(due.cookie(), board.id);
        await attesa(300);

        const ultimaPresenza = ascoltoUno.eventi('presence').at(-1);
        expect(ultimaPresenza.payload).toHaveLength(2);
        expect(ultimaPresenza.payload.map((p) => p.name).sort()).toEqual(['Due', 'Uno']);

        // Chi esce sparisce dall'elenco degli altri.
        ascoltoDue.socket.close();
        await attesa(400);
        expect(ascoltoUno.eventi('presence').at(-1).payload).toHaveLength(1);

        ascoltoUno.socket.close();
    });

    it('un commento arriva in tempo reale e genera la notifica a chi segue la card', async () => {
        const { uno, due, board, lista } = await coppia();

        const card = (await uno('/cards', {
            method: 'POST',
            body: JSON.stringify({ listId: lista.id, title: 'Discussione' }),
        })).body;

        // Uno scrive per primo: da qui in poi segue la card.
        await uno(`/cards/${card.id}/comments`, {
            method: 'POST',
            body: JSON.stringify({ body: 'Comincio io' }),
        });

        const ascoltoUno = await ascolta(uno.cookie(), board.id);

        await due(`/cards/${card.id}/comments`, {
            method: 'POST',
            body: JSON.stringify({ body: 'Rispondo' }),
        });
        await attesa(400);

        expect(ascoltoUno.eventi('comment:created')[0]?.payload.body).toBe('Rispondo');

        const posta = (await uno('/notifications')).body;
        expect(posta.unread).toBeGreaterThan(0);
        expect(posta.notifications[0].activity.action).toBe('comment:created');

        // Chi ha scritto non si auto-notifica.
        const postaDue = (await due('/notifications')).body;
        expect(postaDue.notifications.every((n) => n.activity.action !== 'comment:created')).toBe(true);

        ascoltoUno.socket.close();
    });
});
