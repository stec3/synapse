import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { startServer, stopServer, registra, unico } from './helpers.mjs';

beforeAll(startServer);
afterAll(stopServer);

/** Un workspace con dentro owner e una seconda persona col ruolo richiesto. */
async function scenario(ruolo) {
    const marca = unico();
    const emailOspite = `ospite-${marca}@prova.test`;

    const { client: owner } = await registra('Owner', `owner-${marca}@prova.test`);
    const { client: ospite } = await registra('Ospite', emailOspite);

    const workspace = (await owner('/workspaces', {
        method: 'POST',
        body: JSON.stringify({ name: 'Prova permessi' }),
    })).body;

    const invito = (await owner(`/workspaces/${workspace.id}/invitations`, {
        method: 'POST',
        body: JSON.stringify({ email: emailOspite, role: ruolo }),
    })).body;

    await ospite(`/invitations/${invito.token}/accept`, { method: 'POST' });

    const dettaglio = (await owner(`/workspaces/${workspace.id}`)).body;
    const board = dettaglio.boards[0];
    const lista = (await owner(`/boards/${board.id}`)).body.lists[0];

    return { owner, ospite, workspace, board, lista, emailOspite };
}

describe('permessi per ruolo', () => {
    it('a chi non e\' membro il workspace risulta 404, non 403', async () => {
        const { workspace } = await scenario('member');
        const { client: estraneo } = await registra('Estraneo', `estraneo-${unico()}@prova.test`);

        // 403 confermerebbe che quel workspace esiste. 404 non dice niente.
        expect((await estraneo(`/workspaces/${workspace.id}`)).status).toBe(404);
    });

    it('un viewer legge ma non scrive', async () => {
        const { ospite, board, lista } = await scenario('viewer');

        expect((await ospite(`/boards/${board.id}`)).status).toBe(200);

        const scrittura = await ospite('/cards', {
            method: 'POST',
            body: JSON.stringify({ listId: lista.id, title: 'Non dovrei riuscirci' }),
        });
        expect(scrittura.status).toBe(403);
    });

    it('un member scrive contenuto ma non elimina il workspace', async () => {
        const { ospite, workspace, lista } = await scenario('member');

        const scrittura = await ospite('/cards', {
            method: 'POST',
            body: JSON.stringify({ listId: lista.id, title: 'Questa ci sta' }),
        });
        expect(scrittura.status).toBe(201);

        expect((await ospite(`/workspaces/${workspace.id}`, { method: 'DELETE' })).status).toBe(403);
    });

    it('un admin non puo\' nominare owner qualcun altro', async () => {
        const { ospite, workspace, emailOspite } = await scenario('admin');

        const terzo = `terzo-${unico()}@prova.test`;
        await registra('Terzo', terzo);

        const invito = await ospite(`/workspaces/${workspace.id}/invitations`, {
            method: 'POST',
            body: JSON.stringify({ email: terzo, role: 'owner' }),
        });

        // Solo un owner crea un altro owner: e' l'unico grado che da' anche il
        // potere di cancellare il workspace.
        expect(invito.status).toBe(403);
        expect(emailOspite).toContain('ospite');
    });

    it('nessuno puo\' cambiare il proprio ruolo', async () => {
        const { owner, workspace } = await scenario('member');
        const io = (await owner('/auth/me')).body;

        const tentativo = await owner(`/workspaces/${workspace.id}/members/${io.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ role: 'viewer' }),
        });
        expect(tentativo.status).toBe(400);
    });

    it('l\'unico owner non puo\' abbandonare il workspace', async () => {
        const { owner, workspace } = await scenario('member');

        const uscita = await owner(`/workspaces/${workspace.id}/leave`, { method: 'POST' });
        // Resterebbe un workspace che nessuno puo' amministrare ne' cancellare.
        expect(uscita.status).toBe(400);
    });

    it('una card non si sposta nella board di un altro workspace', async () => {
        const { owner, lista } = await scenario('member');

        const card = (await owner('/cards', {
            method: 'POST',
            body: JSON.stringify({ listId: lista.id, title: 'Da spostare' }),
        })).body;

        // Secondo workspace, con una sua lista: conoscerne l'id non deve
        // bastare per trascinarci dentro una card che sta altrove.
        const altro = (await owner('/workspaces', {
            method: 'POST',
            body: JSON.stringify({ name: 'Altro workspace' }),
        })).body;
        const altraBoard = (await owner(`/workspaces/${altro.id}`)).body.boards[0];
        const altraLista = (await owner(`/boards/${altraBoard.id}`)).body.lists[0];

        const spostamento = await owner(`/cards/${card.id}/move`, {
            method: 'PATCH',
            body: JSON.stringify({ listId: altraLista.id, position: 0 }),
        });
        expect(spostamento.status).toBe(400);
    });
});
