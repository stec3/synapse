const express = require('express');

const prisma = require('../db');
const { HttpError, requireUser, requirePermission } = require('../lib/auth');
const { fromCard, fromComment } = require('../lib/resolve');
const { broadcast } = require('../lib/realtime');
const { record, partecipantiCard } = require('../lib/activity');
const validate = require('../lib/validate');

const router = express.Router();

router.use(requireUser);

const autore = { select: { id: true, name: true, email: true } };

// GET /api/cards/:id — la card con la sua discussione.
router.get('/cards/:id', fromCard, requirePermission('workspace:read'), async (req, res) => {
    const comments = await prisma.comment.findMany({
        where: { cardId: req.params.id },
        include: { author: autore },
        orderBy: { createdAt: 'asc' },
    });

    res.json({ ...req.resource, comments, role: req.membership.role });
});

// POST /api/cards/:id/comments
router.post('/cards/:id/comments', fromCard, requirePermission('content:write'), async (req, res) => {
    const body = validate.text(req.body.body, 'body', { max: 2000 });
    const card = req.resource;

    const comment = await prisma.comment.create({
        data: { body, cardId: card.id, authorId: req.user.id },
        include: { author: autore },
    });

    broadcast(card.list.boardId, 'comment:created', comment, req.user.id);

    // Si avvisa chi ha gia' scritto su questa card: sono le persone che stanno
    // seguendo quella discussione. Avvisare tutto il workspace a ogni commento
    // renderebbe le notifiche rumore da ignorare.
    await record({
        workspaceId: req.workspaceId,
        actorId: req.user.id,
        action: 'comment:created',
        targetTitle: card.title,
        detail: body.slice(0, 120),
        boardId: card.list.boardId,
        cardId: card.id,
        notify: await partecipantiCard(card.id),
    });

    res.status(201).json(comment);
});

// DELETE /api/comments/:id
router.delete('/comments/:id', fromComment, requirePermission('workspace:read'), async (req, res) => {
    const comment = req.resource;

    // Il proprio commento si cancella sempre; quello altrui solo se si ha il
    // grado per moderare. Un member non modera i commenti degli altri.
    const puoModerare = ['owner', 'admin'].includes(req.membership.role);
    if (comment.authorId !== req.user.id && !puoModerare) {
        throw new HttpError(403, 'Puoi eliminare solo i tuoi commenti.');
    }

    await prisma.comment.delete({ where: { id: comment.id } });

    broadcast(
        comment.card.list.boardId,
        'comment:deleted',
        { id: comment.id, cardId: comment.cardId },
        req.user.id,
    );
    res.status(204).end();
});

module.exports = router;
