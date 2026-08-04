const crypto = require('crypto');
const express = require('express');

const prisma = require('../db');
const { HttpError, requireUser, requirePermission } = require('../lib/auth');
const { canAssignRole, ROLES } = require('../lib/roles');
const { record } = require('../lib/activity');
const validate = require('../lib/validate');

const router = express.Router();

router.use(requireUser);

const INVITE_LIFETIME_DAYS = 7;

/* -------------------------------------------------------------------------
 * Workspace
 * ---------------------------------------------------------------------- */

// GET /api/workspaces — quelli di cui faccio parte, col mio ruolo.
router.get('/', async (req, res) => {
    const memberships = await prisma.membership.findMany({
        where: { userId: req.user.id },
        include: { workspace: { include: { _count: { select: { boards: true, members: true } } } } },
        orderBy: { createdAt: 'asc' },
    });

    res.json(memberships.map((membership) => ({
        ...membership.workspace,
        role: membership.role,
    })));
});

// POST /api/workspaces — chi lo crea ne diventa owner.
router.post('/', async (req, res) => {
    const name = validate.text(req.body.name, 'name', { max: 60 });

    // Workspace e appartenenza nascono insieme, in una transazione: un
    // workspace senza owner sarebbe inaccessibile a chiunque, compreso chi lo
    // ha appena creato.
    const workspace = await prisma.workspace.create({
        data: {
            name,
            members: { create: { userId: req.user.id, role: 'owner' } },
            boards: { create: { title: 'Prima board', lists: { create: [
                { title: 'Da fare', position: 0 },
                { title: 'In corso', position: 1 },
                { title: 'Fatto', position: 2 },
            ] } } },
        },
        include: { _count: { select: { boards: true, members: true } } },
    });

    res.status(201).json({ ...workspace, role: 'owner' });
});

// GET /api/workspaces/:workspaceId — dettaglio con board e membri.
router.get('/:workspaceId', requirePermission('workspace:read'), async (req, res) => {
    const workspace = await prisma.workspace.findUnique({
        where: { id: req.workspaceId },
        include: {
            boards: { orderBy: { createdAt: 'asc' } },
            members: {
                include: { user: { select: { id: true, name: true, email: true } } },
                orderBy: { createdAt: 'asc' },
            },
        },
    });

    res.json({ ...workspace, role: req.membership.role });
});

router.patch('/:workspaceId', requirePermission('workspace:update'), async (req, res) => {
    const name = validate.text(req.body.name, 'name', { max: 60 });
    res.json(await prisma.workspace.update({ where: { id: req.workspaceId }, data: { name } }));
});

router.delete('/:workspaceId', requirePermission('workspace:delete'), async (req, res) => {
    await prisma.workspace.delete({ where: { id: req.workspaceId } });
    res.status(204).end();
});

// GET /api/workspaces/:workspaceId/activity — cosa e' successo, dal piu' recente.
router.get('/:workspaceId/activity', requirePermission('workspace:read'), async (req, res) => {
    res.json(await prisma.activity.findMany({
        where: { workspaceId: req.workspaceId },
        include: { actor: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'desc' },
        // Un tetto c'e' sempre: senza, il giorno che il workspace ha
        // centomila righe questa rotta le manda tutte al browser.
        take: 60,
    }));
});

/* -------------------------------------------------------------------------
 * Membri
 * ---------------------------------------------------------------------- */

router.patch('/:workspaceId/members/:userId', requirePermission('member:role'), async (req, res) => {
    const role = req.body.role;
    if (!ROLES.includes(role)) throw new HttpError(400, `Ruolo non valido: ${role}`);

    const target = await prisma.membership.findUnique({
        where: { userId_workspaceId: { userId: req.params.userId, workspaceId: req.workspaceId } },
    });
    if (!target) throw new HttpError(404, 'Membro non trovato.');

    // Non ci si declassa da soli: un owner che si toglie il ruolo potrebbe
    // lasciare il workspace senza nessuno che possa amministrarlo.
    if (target.userId === req.user.id) {
        throw new HttpError(400, 'Non puoi cambiare il tuo stesso ruolo.');
    }
    if (!canAssignRole(req.membership.role, role)) {
        throw new HttpError(403, `Il tuo ruolo non permette di assegnare "${role}".`);
    }
    if (!canAssignRole(req.membership.role, target.role)) {
        throw new HttpError(403, 'Non puoi modificare un membro di grado pari o superiore al tuo.');
    }

    const aggiornata = await prisma.membership.update({ where: { id: target.id }, data: { role } });

    const persona = await prisma.user.findUnique({
        where: { id: target.userId },
        select: { name: true },
    });
    // Il cambio di ruolo cambia cosa la persona puo' fare: e' la notifica piu'
    // utile di tutte, perche' altrimenti se ne accorge sbattendo contro un 403.
    await record({
        workspaceId: req.workspaceId,
        actorId: req.user.id,
        action: 'member:role',
        targetTitle: persona.name,
        detail: role,
        notify: [target.userId],
    });

    res.json(aggiornata);
});

router.delete('/:workspaceId/members/:userId', requirePermission('member:remove'), async (req, res) => {
    const target = await prisma.membership.findUnique({
        where: { userId_workspaceId: { userId: req.params.userId, workspaceId: req.workspaceId } },
    });
    if (!target) throw new HttpError(404, 'Membro non trovato.');

    if (target.userId === req.user.id) throw new HttpError(400, 'Per uscire usa "abbandona workspace".');
    if (!canAssignRole(req.membership.role, target.role)) {
        throw new HttpError(403, 'Non puoi rimuovere un membro di grado pari o superiore al tuo.');
    }

    await prisma.membership.delete({ where: { id: target.id } });
    res.status(204).end();
});

// Uscire da un workspace di propria iniziativa.
router.post('/:workspaceId/leave', requirePermission('workspace:read'), async (req, res) => {
    if (req.membership.role === 'owner') {
        const owners = await prisma.membership.count({
            where: { workspaceId: req.workspaceId, role: 'owner' },
        });
        // L'ultimo owner non puo' uscire: resterebbe un workspace che nessuno
        // puo' amministrare ne' cancellare.
        if (owners === 1) {
            throw new HttpError(400, 'Sei l\'unico owner: nomina un altro owner o elimina il workspace.');
        }
    }

    await prisma.membership.delete({ where: { id: req.membership.id } });
    res.status(204).end();
});

/* -------------------------------------------------------------------------
 * Inviti
 * ---------------------------------------------------------------------- */

router.post('/:workspaceId/invitations', requirePermission('member:invite'), async (req, res) => {
    const email = validate.email(req.body.email);
    const role = req.body.role ?? 'member';

    if (!canAssignRole(req.membership.role, role)) {
        throw new HttpError(403, `Il tuo ruolo non permette di invitare come "${role}".`);
    }

    const alreadyMember = await prisma.user.findFirst({
        where: { email, memberships: { some: { workspaceId: req.workspaceId } } },
    });
    if (alreadyMember) throw new HttpError(409, 'Questa persona fa gia\' parte del workspace.');

    const expiresAt = new Date(Date.now() + INVITE_LIFETIME_DAYS * 24 * 60 * 60 * 1000);

    const invitation = await prisma.invitation.create({
        data: {
            email,
            role,
            // 32 byte casuali da crypto, non da Math.random: quest'ultimo e'
            // prevedibile e un token d'invito indovinabile e' un ingresso
            // libero nel workspace.
            token: crypto.randomBytes(32).toString('base64url'),
            workspaceId: req.workspaceId,
            invitedById: req.user.id,
            expiresAt,
        },
    });

    // Senza un servizio di posta il link si consegna a mano: e' onesto dirlo
    // invece di far finta di aver mandato una email.
    res.status(201).json({ ...invitation, link: `/invito/${invitation.token}` });
});

router.get('/:workspaceId/invitations', requirePermission('member:invite'), async (req, res) => {
    res.json(await prisma.invitation.findMany({
        where: { workspaceId: req.workspaceId, acceptedAt: null },
        orderBy: { createdAt: 'desc' },
    }));
});

router.delete('/:workspaceId/invitations/:id', requirePermission('member:invite'), async (req, res) => {
    await prisma.invitation.deleteMany({ where: { id: req.params.id, workspaceId: req.workspaceId } });
    res.status(204).end();
});

module.exports = router;
