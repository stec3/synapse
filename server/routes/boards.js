const express = require('express');

const prisma = require('../db');
const { requireUser, requirePermission } = require('../lib/auth');
const { fromBoard } = require('../lib/resolve');
const { broadcast } = require('../lib/realtime');
const { record } = require('../lib/activity');
const validate = require('../lib/validate');

const router = express.Router();

router.use(requireUser);

const withContent = {
    lists: {
        orderBy: { position: 'asc' },
        include: { cards: { orderBy: { position: 'asc' } } },
    },
};

// POST /api/boards — il workspace arriva dal corpo, quindi requirePermission
// lo legge da li' senza bisogno di risolverlo da una risorsa esistente.
router.post('/', requirePermission('board:create'), async (req, res) => {
    const title = validate.text(req.body.title, 'title', { max: 80 });

    const board = await prisma.board.create({
        data: {
            title,
            workspaceId: req.workspaceId,
            lists: { create: [
                { title: 'Da fare', position: 0 },
                { title: 'In corso', position: 1 },
                { title: 'Fatto', position: 2 },
            ] },
        },
        include: withContent,
    });

    await record({
        workspaceId: req.workspaceId,
        actorId: req.user.id,
        action: 'board:created',
        targetTitle: title,
        boardId: board.id,
    });

    res.status(201).json(board);
});

// GET /api/boards/:id — la board con liste e card, gia' ordinate.
router.get('/:id', fromBoard, requirePermission('workspace:read'), async (req, res) => {
    const board = await prisma.board.findUnique({
        where: { id: req.params.id },
        include: withContent,
    });

    res.json({ ...board, role: req.membership.role });
});

router.patch('/:id', fromBoard, requirePermission('board:update'), async (req, res) => {
    const title = validate.text(req.body.title, 'title', { max: 80 });
    const board = await prisma.board.update({ where: { id: req.params.id }, data: { title } });

    broadcast(board.id, 'board:updated', board, req.user.id);
    res.json(board);
});

router.delete('/:id', fromBoard, requirePermission('board:delete'), async (req, res) => {
    await prisma.board.delete({ where: { id: req.params.id } });

    broadcast(req.params.id, 'board:deleted', { id: req.params.id }, req.user.id);
    res.status(204).end();
});

module.exports = router;
