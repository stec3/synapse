const prisma = require('../db');
const { HttpError } = require('./auth');

/**
 * Risale dalla risorsa al workspace che la contiene.
 *
 * Una card non dice a quale workspace appartiene: bisogna passare per la lista,
 * la board e infine il workspace. Questi middleware fanno quella risalita e
 * scrivono req.workspaceId, che requirePermission legge subito dopo.
 *
 * Il vantaggio di tenerli separati dal controllo dei permessi e' che la catena
 * si legge nella definizione della rotta:
 *
 *     router.patch('/cards/:id', fromCard, requirePermission('content:write'), ...)
 *
 * Chi legge quella riga sa da dove viene il workspace e cosa serve per agire,
 * senza aprire il corpo della funzione.
 */

function resolver(find, notFoundMessage) {
    return async (req, res, next) => {
        try {
            const record = await find(req.params.id);
            if (!record) throw new HttpError(404, notFoundMessage);

            req.workspaceId = record.workspaceId;
            req.resource = record.resource;
            next();
        } catch (error) {
            next(error);
        }
    };
}

const fromBoard = resolver(async (id) => {
    const board = await prisma.board.findUnique({ where: { id } });
    return board && { workspaceId: board.workspaceId, resource: board };
}, 'Board non trovata.');

const fromList = resolver(async (id) => {
    const list = await prisma.list.findUnique({ where: { id }, include: { board: true } });
    return list && { workspaceId: list.board.workspaceId, resource: list };
}, 'Lista non trovata.');

const fromCard = resolver(async (id) => {
    const card = await prisma.card.findUnique({
        where: { id },
        include: { list: { include: { board: true } } },
    });
    return card && { workspaceId: card.list.board.workspaceId, resource: card };
}, 'Card non trovata.');

const fromComment = resolver(async (id) => {
    const comment = await prisma.comment.findUnique({
        where: { id },
        include: { card: { include: { list: { include: { board: true } } } } },
    });
    return comment && { workspaceId: comment.card.list.board.workspaceId, resource: comment };
}, 'Commento non trovato.');

/** Come fromList, ma legge l'id dal corpo invece che dal percorso. */
async function fromBodyList(req, res, next) {
    try {
        const { listId } = req.body;
        if (!listId) throw new HttpError(400, 'Manca listId.');

        const list = await prisma.list.findUnique({ where: { id: listId }, include: { board: true } });
        if (!list) throw new HttpError(404, 'Lista non trovata.');

        req.workspaceId = list.board.workspaceId;
        req.resource = list;
        next();
    } catch (error) {
        next(error);
    }
}

/** Come fromBoard, ma legge l'id dal corpo. */
async function fromBodyBoard(req, res, next) {
    try {
        const { boardId } = req.body;
        if (!boardId) throw new HttpError(400, 'Manca boardId.');

        const board = await prisma.board.findUnique({ where: { id: boardId } });
        if (!board) throw new HttpError(404, 'Board non trovata.');

        req.workspaceId = board.workspaceId;
        req.resource = board;
        next();
    } catch (error) {
        next(error);
    }
}

module.exports = { fromBoard, fromList, fromCard, fromComment, fromBodyList, fromBodyBoard };
