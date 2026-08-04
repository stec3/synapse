import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { startServer, stopServer, creaClient, registra, unico } from './helpers.mjs';

beforeAll(startServer);
afterAll(stopServer);

describe('registrazione e accesso', () => {
    it('registrarsi apre subito la sessione', async () => {
        const { client, status } = await registra('Anna', `anna-${unico()}@prova.test`);
        expect(status).toBe(201);

        const io = await client('/auth/me');
        expect(io.status).toBe(200);
        expect(io.body.name).toBe('Anna');
    });

    it('non restituisce mai l\'hash della password', async () => {
        const { utente } = await registra('Bruno', `bruno-${unico()}@prova.test`);
        expect(utente.passwordHash).toBeUndefined();
    });

    it('rifiuta una seconda registrazione con la stessa email', async () => {
        const email = `doppia-${unico()}@prova.test`;
        await registra('Prima', email);

        const { status } = await registra('Seconda', email);
        expect(status).toBe(409);
    });

    it('rifiuta le password troppo corte', async () => {
        const { status } = await registra('Corta', `corta-${unico()}@prova.test`, 'breve');
        expect(status).toBe(400);
    });

    it('dice la stessa cosa per email inesistente e password sbagliata', async () => {
        const email = `stessa-${unico()}@prova.test`;
        await registra('Carla', email);

        const anonimo = creaClient();
        const sbagliata = await anonimo('/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email, password: 'non-e-questa' }),
        });
        const inesistente = await anonimo('/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email: `nessuno-${unico()}@prova.test`, password: 'non-e-questa' }),
        });

        // Se i due messaggi fossero diversi, provarli in sequenza direbbe a un
        // estraneo quali indirizzi sono registrati.
        expect(sbagliata.status).toBe(401);
        expect(inesistente.status).toBe(401);
        expect(sbagliata.body.error).toBe(inesistente.body.error);
    });

    it('blocca le rotte protette a chi non ha fatto accesso', async () => {
        const anonimo = creaClient();
        expect((await anonimo('/auth/me')).status).toBe(401);
        expect((await anonimo('/workspaces')).status).toBe(401);
    });

    it('uscire invalida la sessione', async () => {
        const { client } = await registra('Dario', `dario-${unico()}@prova.test`);
        expect((await client('/auth/me')).status).toBe(200);

        await client('/auth/logout', { method: 'POST' });
        expect((await client('/auth/me')).status).toBe(401);
    });
});
