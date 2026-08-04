const express = require('express');

const prisma = require('../db');
const { HttpError, requireAdmin } = require('../lib/auth');

const router = express.Router();

/**
 * L'area di chi gestisce l'istanza.
 *
 * E' un livello diverso dai ruoli dei workspace: quelli descrivono cosa si può
 * fare dentro uno spazio condiviso, qui si guarda il server nel suo insieme.
 *
 * Il flag `isAdmin` si assegna solo da riga di comando (`npm run admin`) e non
 * esiste nessuna rotta che lo cambi: un endpoint capace di promuovere qualcuno
 * ad amministratore sarebbe il bersaglio più prezioso di tutta l'applicazione.
 */

router.use(requireAdmin);

// GET /api/admin — chi è iscritto, cosa esiste, quanto è grande.
router.get('/', async (req, res) => {
    const utenti = await prisma.user.findMany({
        select: {
            id: true,
            name: true,
            email: true,
            createdAt: true,
            isAdmin: true,
            disabledAt: true,
            // Mai passwordHash: non serve a niente su questa schermata, e un
            // campo che non viene mai spedito non può essere spedito per
            // sbaglio.
            _count: { select: { memberships: true, comments: true } },
        },
        orderBy: { createdAt: 'desc' },
    });

    const workspaces = await prisma.workspace.findMany({
        select: {
            id: true,
            name: true,
            createdAt: true,
            _count: { select: { members: true, boards: true } },
            members: {
                where: { role: 'owner' },
                select: { user: { select: { id: true, name: true, email: true } } },
            },
        },
        orderBy: { createdAt: 'desc' },
    });

    const [board, list, card, comment] = await Promise.all([
        prisma.board.count(),
        prisma.list.count(),
        prisma.card.count(),
        prisma.comment.count(),
    ]);

    res.json({
        utenti,
        workspaces,
        totali: {
            utenti: utenti.length,
            sospesi: utenti.filter((u) => u.disabledAt).length,
            workspaces: workspaces.length,
            board,
            list,
            card,
            comment,
        },
    });
});

/** Chi si sta amministrando, con i controlli che valgono per tutte le azioni. */
async function bersaglio(req) {
    const utente = await prisma.user.findUnique({
        where: { id: req.params.id },
        select: { id: true, name: true, email: true, isAdmin: true, disabledAt: true },
    });
    if (!utente) throw new HttpError(404, 'Utente non trovato.');

    // Nessuno si sospende o si cancella da solo: sarebbe il modo più veloce di
    // restare fuori dalla propria istanza senza nessuno che possa riaprirla.
    if (utente.id === req.user.id) {
        throw new HttpError(400, 'Non puoi amministrare il tuo stesso account.');
    }
    // E nemmeno si tocca un altro amministratore dall'interfaccia: quel grado
    // si dà e si toglie da riga di comando, dove serve accesso al server.
    if (utente.isAdmin) {
        throw new HttpError(403, 'Gli amministratori si gestiscono da riga di comando.');
    }

    return utente;
}

// PATCH /api/admin/utenti/:id — sospendi o riattiva.
router.patch('/utenti/:id', async (req, res) => {
    const utente = await bersaglio(req);
    const sospeso = Boolean(req.body?.sospeso);

    res.json(await prisma.user.update({
        where: { id: utente.id },
        data: { disabledAt: sospeso ? new Date() : null },
        select: { id: true, name: true, email: true, disabledAt: true },
    }));
});

// DELETE /api/admin/utenti/:id — elimina l'account e tutto ciò che ne dipende.
router.delete('/utenti/:id', async (req, res) => {
    const utente = await bersaglio(req);

    // I workspace non hanno una chiave esterna verso User, quindi non spariscono
    // col loro creatore: quelli di cui era l'unico owner resterebbero senza
    // nessuno che possa amministrarli o cancellarli.
    const orfani = await prisma.workspace.findMany({
        where: {
            members: { some: { userId: utente.id, role: 'owner' } },
            AND: { members: { every: { OR: [{ userId: utente.id }, { role: { not: 'owner' } }] } } },
        },
        select: { id: true },
    });

    await prisma.$transaction([
        prisma.workspace.deleteMany({ where: { id: { in: orfani.map((w) => w.id) } } }),
        prisma.user.delete({ where: { id: utente.id } }),
    ]);

    res.json({ eliminato: utente.email, workspaceRimossi: orfani.length });
});

module.exports = router;
