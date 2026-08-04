const express = require('express');

const prisma = require('../db');
const { requireUser } = require('../lib/auth');

const router = express.Router();

router.use(requireUser);

/**
 * Le notifiche di chi sta chiamando.
 *
 * Non c'e' controllo di permessi perche' non c'e' niente da controllare: si
 * legge sempre e solo la propria posta, filtrata per userId. Una rotta che
 * accettasse un userId dal client sarebbe il modo piu' semplice di far leggere
 * a chiunque le notifiche di chiunque.
 */

const LIMITE = 50;

// GET /api/notifications
router.get('/', async (req, res) => {
    const notifications = await prisma.notification.findMany({
        where: { userId: req.user.id },
        include: {
            activity: {
                include: {
                    actor: { select: { id: true, name: true } },
                    workspace: { select: { id: true, name: true } },
                },
            },
        },
        orderBy: { createdAt: 'desc' },
        take: LIMITE,
    });

    res.json({
        notifications,
        unread: notifications.filter((notifica) => !notifica.readAt).length,
    });
});

// POST /api/notifications/read — segna tutto come letto.
router.post('/read', async (req, res) => {
    await prisma.notification.updateMany({
        where: { userId: req.user.id, readAt: null },
        data: { readAt: new Date() },
    });
    res.status(204).end();
});

module.exports = router;
