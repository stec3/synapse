#!/usr/bin/env node
require('dotenv/config');

const prisma = require('../db');

/**
 * Gestione degli amministratori dell'istanza.
 *
 * Sta qui e non in una rotta di proposito: per promuovere qualcuno bisogna
 * avere accesso al server e al suo database. Un endpoint capace di dare il
 * grado di amministratore sarebbe il bersaglio più prezioso dell'applicazione,
 * e nessuna quantità di controlli lo renderebbe sicuro quanto la sua assenza.
 *
 * Uso:
 *     npm run admin -- elenco
 *     npm run admin -- promuovi ste.carta@icloud.com
 *     npm run admin -- revoca ste.carta@icloud.com
 */

const [azione, email] = process.argv.slice(2);

async function elenco() {
    const utenti = await prisma.user.findMany({
        select: { name: true, email: true, isAdmin: true, disabledAt: true, createdAt: true },
        orderBy: { createdAt: 'asc' },
    });

    if (!utenti.length) return console.log('Nessun utente registrato.');

    for (const u of utenti) {
        const segni = [u.isAdmin ? 'AMMINISTRATORE' : '', u.disabledAt ? 'sospeso' : '']
            .filter(Boolean)
            .join(', ');
        console.log(`  ${u.name.padEnd(22)}${u.email.padEnd(34)}${segni}`);
    }
    console.log(`\n${utenti.length} utenti, ${utenti.filter((u) => u.isAdmin).length} amministratori.`);
}

async function cambia(isAdmin) {
    if (!email) {
        throw new Error(`Manca l'email. Esempio: npm run admin -- ${azione} tu@esempio.it`);
    }

    const utente = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (!utente) throw new Error(`Nessun utente con l'email ${email}.`);

    if (utente.isAdmin === isAdmin) {
        return console.log(`${utente.name} è già ${isAdmin ? 'amministratore' : 'un utente normale'}.`);
    }

    // Togliere il grado all'ultimo amministratore lascerebbe l'istanza senza
    // nessuno che possa entrare nell'area di amministrazione. Si può ancora
    // fare da qui, ma bisogna prima nominarne un altro.
    if (!isAdmin) {
        const quanti = await prisma.user.count({ where: { isAdmin: true } });
        if (quanti <= 1) {
            throw new Error('È l\'unico amministratore: promuovine un altro prima di revocare questo.');
        }
    }

    await prisma.user.update({ where: { id: utente.id }, data: { isAdmin } });
    console.log(`${utente.name} <${utente.email}> ora ${isAdmin ? 'è amministratore' : 'non è più amministratore'}.`);
}

const azioni = {
    elenco,
    promuovi: () => cambia(true),
    revoca: () => cambia(false),
};

(async () => {
    const scelta = azioni[azione];
    if (!scelta) {
        console.error('Azioni: elenco | promuovi <email> | revoca <email>');
        process.exit(1);
    }

    try {
        await scelta();
    } catch (errore) {
        console.error(errore.message);
        process.exit(1);
    }
})();
