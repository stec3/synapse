const express = require('express');

const prisma = require('../db');
const { HttpError, requireUser, requirePermission } = require('../lib/auth');
const { fromList, fromCard, fromBodyList, fromBodyBoard } = require('../lib/resolve');
const { broadcast } = require('../lib/realtime');
const { record } = require('../lib/activity');
const validate = require('../lib/validate');

const router = express.Router();

router.use(requireUser);

/* -------------------------------------------------------------------------
 * Liste
 * ---------------------------------------------------------------------- */

router.post('/lists', fromBodyBoard, requirePermission('content:write'), async (req, res) => {
    const title = validate.text(req.body.title, 'title', { max: 60 });
    const boardId = req.resource.id;

    // La posizione la decide il server contando quelle esistenti: se la
    // scegliesse il client, due schede aperte contemporaneamente
    // proporrebbero lo stesso numero.
    const position = await prisma.list.count({ where: { boardId } });
    const list = await prisma.list.create({ data: { title, position, boardId } });

    const payload = { ...list, cards: [] };
    broadcast(boardId, 'list:created', payload, req.user.id);
    await record({
        workspaceId: req.workspaceId,
        actorId: req.user.id,
        action: 'list:created',
        targetTitle: title,
        boardId,
    });
    res.status(201).json(payload);
});

router.patch('/lists/:id', fromList, requirePermission('content:write'), async (req, res) => {
    const title = validate.text(req.body.title, 'title', { max: 60 });
    const list = await prisma.list.update({ where: { id: req.params.id }, data: { title } });

    broadcast(req.resource.boardId, 'list:updated', list, req.user.id);
    res.json(list);
});

router.delete('/lists/:id', fromList, requirePermission('content:write'), async (req, res) => {
    const list = req.resource;

    await prisma.$transaction([
        prisma.list.delete({ where: { id: list.id } }),
        // Le liste dopo quella cancellata scalano di uno, altrimenti restano
        // buchi nella numerazione e il prossimo inserimento finisce nel posto
        // sbagliato.
        prisma.list.updateMany({
            where: { boardId: list.boardId, position: { gt: list.position } },
            data: { position: { decrement: 1 } },
        }),
    ]);

    broadcast(list.boardId, 'list:deleted', { id: list.id }, req.user.id);
    await record({
        workspaceId: req.workspaceId,
        actorId: req.user.id,
        action: 'list:deleted',
        targetTitle: list.title,
        boardId: list.boardId,
    });
    res.status(204).end();
});

/* -------------------------------------------------------------------------
 * Card
 * ---------------------------------------------------------------------- */

router.post('/cards', fromBodyList, requirePermission('content:write'), async (req, res) => {
    const title = validate.text(req.body.title, 'title', { max: 200 });
    const list = req.resource;

    const position = await prisma.card.count({ where: { listId: list.id } });
    const card = await prisma.card.create({
        data: { title, description: req.body.description ?? '', listId: list.id, position },
    });

    broadcast(list.boardId, 'card:created', card, req.user.id);
    await record({
        workspaceId: req.workspaceId,
        actorId: req.user.id,
        action: 'card:created',
        targetTitle: title,
        detail: list.title,
        boardId: list.boardId,
        cardId: card.id,
    });
    res.status(201).json(card);
});

router.patch('/cards/:id', fromCard, requirePermission('content:write'), async (req, res) => {
    const data = {};
    if (req.body.title !== undefined) data.title = validate.text(req.body.title, 'title', { max: 200 });
    if (req.body.description !== undefined) {
        data.description = String(req.body.description).slice(0, 2000);
    }
    if (!Object.keys(data).length) throw new HttpError(400, 'Niente da aggiornare.');

    const card = await prisma.card.update({ where: { id: req.params.id }, data });

    broadcast(req.resource.list.boardId, 'card:updated', card, req.user.id);
    res.json(card);
});

// PATCH /api/cards/:id/move — il trascinamento.
//
// Spostare una card significa toccare tre cose insieme: chiudere il buco che
// lascia nella lista di partenza, aprire lo spazio in quella di arrivo, e poi
// spostarla. Le tre operazioni stanno in una transazione: se fallisce quella
// di mezzo, non deve restare una board con due card nella stessa posizione o
// un buco nella numerazione.
router.patch('/cards/:id/move', fromCard, requirePermission('content:write'), async (req, res) => {
    const card = req.resource;
    const targetPosition = validate.position(req.body.position);
    const { listId: targetListId } = req.body;
    if (!targetListId) throw new HttpError(400, 'Manca listId.');

    const targetList = await prisma.list.findUnique({ where: { id: targetListId } });
    if (!targetList) throw new HttpError(404, 'Lista di destinazione non trovata.');

    // La lista di arrivo deve stare nella stessa board: senza questo controllo
    // si potrebbe spostare una card dentro la board di un altro workspace
    // conoscendo l'id di una sua lista.
    if (targetList.boardId !== card.list.boardId) {
        throw new HttpError(400, 'Non si puo\' spostare una card in un\'altra board.');
    }

    await prisma.$transaction(async (tx) => {
        // 1. Chiudo il buco lasciato nella lista di partenza.
        await tx.card.updateMany({
            where: { listId: card.listId, position: { gt: card.position } },
            data: { position: { decrement: 1 } },
        });

        // 2. Faccio spazio nella lista di arrivo.
        await tx.card.updateMany({
            where: { listId: targetListId, position: { gte: targetPosition } },
            data: { position: { increment: 1 } },
        });

        // 3. Sposto la card.
        await tx.card.update({
            where: { id: card.id },
            data: { listId: targetListId, position: targetPosition },
        });
    });

    broadcast(
        card.list.boardId,
        'card:moved',
        { id: card.id, fromListId: card.listId, listId: targetListId, position: targetPosition },
        req.user.id,
    );
    await record({
        workspaceId: req.workspaceId,
        actorId: req.user.id,
        action: 'card:moved',
        targetTitle: card.title,
        detail: targetList.title,
        boardId: card.list.boardId,
        cardId: card.id,
    });
    res.json({ ok: true });
});

router.delete('/cards/:id', fromCard, requirePermission('content:write'), async (req, res) => {
    const card = req.resource;

    await prisma.$transaction([
        prisma.card.delete({ where: { id: card.id } }),
        prisma.card.updateMany({
            where: { listId: card.listId, position: { gt: card.position } },
            data: { position: { decrement: 1 } },
        }),
    ]);

    broadcast(card.list.boardId, 'card:deleted', { id: card.id, listId: card.listId }, req.user.id);
    await record({
        workspaceId: req.workspaceId,
        actorId: req.user.id,
        action: 'card:deleted',
        targetTitle: card.title,
        boardId: card.list.boardId,
    });
    res.status(204).end();
});

module.exports = router;
