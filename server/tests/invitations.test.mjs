import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { startServer, stopServer, registra, unico, creaClient } from './helpers.mjs';

beforeAll(startServer);
afterAll(stopServer);

describe('inviti', () => {
    it('e\' nominativo: girarlo a un altro indirizzo non funziona', async () => {
        const marca = unico();
        const emailInvitato = `invitato-${marca}@prova.test`;

        const { client: owner } = await registra('Owner', `owner-${marca}@prova.test`);
        const { client: invitato } = await registra('Invitato', emailInvitato);
        const { client: intruso } = await registra('Intruso', `intruso-${marca}@prova.test`);

        const workspace = (await owner('/workspaces', {
            method: 'POST',
            body: JSON.stringify({ name: 'Inviti' }),
        })).body;

        const invito = (await owner(`/workspaces/${workspace.id}/invitations`, {
            method: 'POST',
            body: JSON.stringify({ email: emailInvitato, role: 'member' }),
        })).body;

        expect((await intruso(`/invitations/${invito.token}/accept`, { method: 'POST' })).status).toBe(403);
        expect((await invitato(`/invitations/${invito.token}/accept`, { method: 'POST' })).status).toBe(201);
        // Consumato al primo uso: un link che resta valido e' un ingresso aperto.
        expect((await invitato(`/invitations/${invito.token}/accept`, { method: 'POST' })).status).toBe(410);
    });

    it('il riepilogo si legge anche da disconnessi, accettare no', async () => {
        const marca = unico();
        const emailInvitato = `vedo-${marca}@prova.test`;

        const { client: owner } = await registra('Owner', `owner2-${marca}@prova.test`);
        await registra('Invitato', emailInvitato);

        const workspace = (await owner('/workspaces', {
            method: 'POST',
            body: JSON.stringify({ name: 'Anteprima' }),
        })).body;
        const invito = (await owner(`/workspaces/${workspace.id}/invitations`, {
            method: 'POST',
            body: JSON.stringify({ email: emailInvitato, role: 'member' }),
        })).body;

        const anonimo = creaClient();

        const anteprima = await anonimo(`/invitations/${invito.token}`);
        expect(anteprima.status).toBe(200);
        expect(anteprima.body.workspace.name).toBe('Anteprima');

        expect((await anonimo(`/invitations/${invito.token}/accept`, { method: 'POST' })).status).toBe(401);
    });

    it('un token inventato non esiste', async () => {
        expect((await creaClient()('/invitations/token-inventato')).status).toBe(404);
    });

    it('non si invita chi fa gia\' parte del workspace', async () => {
        const marca = unico();
        const emailInvitato = `gia-dentro-${marca}@prova.test`;

        const { client: owner } = await registra('Owner', `owner3-${marca}@prova.test`);
        const { client: invitato } = await registra('Dentro', emailInvitato);

        const workspace = (await owner('/workspaces', {
            method: 'POST',
            body: JSON.stringify({ name: 'Doppio invito' }),
        })).body;

        const primo = (await owner(`/workspaces/${workspace.id}/invitations`, {
            method: 'POST',
            body: JSON.stringify({ email: emailInvitato, role: 'member' }),
        })).body;
        await invitato(`/invitations/${primo.token}/accept`, { method: 'POST' });

        const secondo = await owner(`/workspaces/${workspace.id}/invitations`, {
            method: 'POST',
            body: JSON.stringify({ email: emailInvitato, role: 'member' }),
        });
        expect(secondo.status).toBe(409);
    });
});
