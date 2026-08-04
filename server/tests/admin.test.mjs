import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createRequire } from 'node:module';
import { startServer, stopServer, registra, unico } from './helpers.mjs';

const require = createRequire(import.meta.url);
const prisma = require('../db.js');

beforeAll(startServer);
afterAll(stopServer);

/** Registra qualcuno e lo promuove ad amministratore direttamente nel database. */
async function amministratore() {
    const { client, utente } = await registra('Capo', `capo-${unico()}@prova.test`);
    await prisma.user.update({ where: { id: utente.id }, data: { isAdmin: true } });

    // Il flag si legge a ogni richiesta da loadUser, quindi il cookie che ha
    // gia' in mano vale gia' come amministratore: non serve rifare l'accesso.
    return { client, utente };
}

describe('area di amministrazione', () => {
    it('a chi non e\' amministratore non risulta nemmeno esistere', async () => {
        const { client } = await registra('Normale', `normale-${unico()}@prova.test`);

        // 404 e non 403: un 403 confermerebbe che l'area esiste.
        expect((await client('/admin')).status).toBe(404);
        expect((await client('/admin/utenti/qualsiasi', { method: 'DELETE' })).status).toBe(404);
    });

    it('a chi non ha fatto accesso risponde 401', async () => {
        const { creaClient } = await import('./helpers.mjs');
        expect((await creaClient()('/admin')).status).toBe(401);
    });

    it('l\'amministratore vede tutti gli iscritti e i totali', async () => {
        const { client } = await amministratore();
        await registra('Visibile', `visibile-${unico()}@prova.test`);

        const { status, body } = await client('/admin');
        expect(status).toBe(200);
        expect(body.totali.utenti).toBeGreaterThan(1);
        expect(body.utenti.some((u) => u.name === 'Visibile')).toBe(true);
    });

    it('non spedisce mai l\'hash delle password', async () => {
        const { client } = await amministratore();
        const { body } = await client('/admin');

        // Il campo non serve a quella schermata: quello che non parte mai non
        // puo' partire per sbaglio.
        expect(body.utenti.every((u) => u.passwordHash === undefined)).toBe(true);
    });

    it('sospende un account, e da sospeso non si entra piu\'', async () => {
        const { client: capo } = await amministratore();
        const email = `sospeso-${unico()}@prova.test`;
        const { client: vittima, utente } = await registra('Vittima', email);

        expect((await vittima('/auth/me')).status).toBe(200);

        const sospensione = await capo(`/admin/utenti/${utente.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ sospeso: true }),
        });
        expect(sospensione.status).toBe(200);
        expect(sospensione.body.disabledAt).not.toBeNull();

        // Il token che aveva in mano era valido per giorni: la sospensione deve
        // valere subito, non alla scadenza.
        expect((await vittima('/auth/me')).status).toBe(401);

        const rientro = await vittima('/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email, password: 'prova-locale-123' }),
        });
        expect(rientro.status).toBe(403);
    });

    it('riattiva un account sospeso', async () => {
        const { client: capo } = await amministratore();
        const email = `riattivo-${unico()}@prova.test`;
        const { utente } = await registra('Riattivabile', email);

        await capo(`/admin/utenti/${utente.id}`, {
            method: 'PATCH', body: JSON.stringify({ sospeso: true }),
        });
        const ripresa = await capo(`/admin/utenti/${utente.id}`, {
            method: 'PATCH', body: JSON.stringify({ sospeso: false }),
        });

        expect(ripresa.body.disabledAt).toBeNull();

        const { creaClient } = await import('./helpers.mjs');
        const rientro = await creaClient()('/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email, password: 'prova-locale-123' }),
        });
        expect(rientro.status).toBe(200);
    });

    it('non ci si puo\' amministrare da soli', async () => {
        const { client, utente } = await amministratore();

        const suicidio = await client(`/admin/utenti/${utente.id}`, {
            method: 'PATCH', body: JSON.stringify({ sospeso: true }),
        });
        expect(suicidio.status).toBe(400);
        expect((await client(`/admin/utenti/${utente.id}`, { method: 'DELETE' })).status).toBe(400);
    });

    it('un amministratore non tocca un altro amministratore', async () => {
        const { client } = await amministratore();
        const { utente: altro } = await amministratore();

        const tentativo = await client(`/admin/utenti/${altro.id}`, {
            method: 'PATCH', body: JSON.stringify({ sospeso: true }),
        });
        // Quel grado si da' e si toglie da riga di comando, dove serve accesso
        // al server: dall'interfaccia no.
        expect(tentativo.status).toBe(403);
    });

    it('eliminare un utente porta via i workspace di cui era l\'unico owner', async () => {
        const { client: capo } = await amministratore();
        const { client: tizio, utente } = await registra('Tizio', `tizio-${unico()}@prova.test`);

        const workspace = (await tizio('/workspaces', {
            method: 'POST', body: JSON.stringify({ name: 'Resterebbe orfano' }),
        })).body;

        const esito = await capo(`/admin/utenti/${utente.id}`, { method: 'DELETE' });
        expect(esito.status).toBe(200);
        expect(esito.body.workspaceRimossi).toBe(1);

        // Senza questo, resterebbe uno spazio che nessuno puo' amministrare ne'
        // cancellare: Workspace non ha una chiave esterna verso User, quindi
        // non sparisce da solo col suo creatore.
        expect(await prisma.workspace.findUnique({ where: { id: workspace.id } })).toBeNull();
        expect(await prisma.user.findUnique({ where: { id: utente.id } })).toBeNull();
    });

    it('un workspace con un altro owner sopravvive alla cancellazione', async () => {
        const { client: capo } = await amministratore();

        const marca = unico();
        const emailSocio = `socio-${marca}@prova.test`;
        const { client: primo, utente: primoUtente } = await registra('Primo', `primo-${marca}@prova.test`);
        const { client: socio } = await registra('Socio', emailSocio);

        const workspace = (await primo('/workspaces', {
            method: 'POST', body: JSON.stringify({ name: 'Ha due owner' }),
        })).body;

        const invito = (await primo(`/workspaces/${workspace.id}/invitations`, {
            method: 'POST', body: JSON.stringify({ email: emailSocio, role: 'owner' }),
        })).body;
        await socio(`/invitations/${invito.token}/accept`, { method: 'POST' });

        const esito = await capo(`/admin/utenti/${primoUtente.id}`, { method: 'DELETE' });
        expect(esito.body.workspaceRimossi).toBe(0);
        expect(await prisma.workspace.findUnique({ where: { id: workspace.id } })).not.toBeNull();
    });
});
