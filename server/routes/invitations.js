const express = require('express');

const prisma = require('../db');
const { HttpError, requireUser } = require('../lib/auth');
const { record } = require('../lib/activity');

const router = express.Router();

/**
 * Accettazione degli inviti.
 *
 * Sta fuori da /workspaces perche' chi accetta un invito, per definizione, non
 * fa ancora parte del workspace: passare dal controllo dei permessi
 * risponderebbe sempre "workspace non trovato".
 */

// GET /api/invitations/:token — cosa sto per accettare, prima di accettarlo.
router.get('/:token', async (req, res) => {
    const invitation = await prisma.invitation.findUnique({
        where: { token: req.params.token },
        include: {
            workspace: { select: { id: true, name: true } },
            invitedBy: { select: { name: true } },
        },
    });

    if (!invitation) throw new HttpError(404, 'Invito non valido.');
    if (invitation.acceptedAt) throw new HttpError(410, 'Questo invito e\' gia\' stato usato.');
    if (invitation.expiresAt < new Date()) throw new HttpError(410, 'Questo invito e\' scaduto.');

    res.json({
        workspace: invitation.workspace,
        role: invitation.role,
        invitedBy: invitation.invitedBy.name,
        email: invitation.email,
    });
});

// POST /api/invitations/:token/accept
router.post('/:token/accept', requireUser, async (req, res) => {
    const invitation = await prisma.invitation.findUnique({ where: { token: req.params.token } });

    if (!invitation) throw new HttpError(404, 'Invito non valido.');
    if (invitation.acceptedAt) throw new HttpError(410, 'Questo invito e\' gia\' stato usato.');
    if (invitation.expiresAt < new Date()) throw new HttpError(410, 'Questo invito e\' scaduto.');

    // L'invito e' nominativo: girarlo a un altro indirizzo non deve funzionare,
    // altrimenti il controllo su chi entra nel workspace non esiste.
    if (invitation.email !== req.user.email.toLowerCase()) {
        throw new HttpError(403, `Questo invito e\' per ${invitation.email}.`);
    }

    // Le due scritture stanno insieme: un invito segnato come usato senza
    // l'appartenenza creata lascerebbe la persona fuori e senza modo di
    // rientrare.
    const [membership] = await prisma.$transaction([
        prisma.membership.create({
            data: { userId: req.user.id, workspaceId: invitation.workspaceId, role: invitation.role },
        }),
        prisma.invitation.update({
            where: { id: invitation.id },
            data: { acceptedAt: new Date() },
        }),
    ]);

    // Chi era gia' dentro viene avvisato che il workspace ha una persona in
    // piu': e' l'unico evento di appartenenza che riguarda tutti.
    const membri = await prisma.membership.findMany({
        where: { workspaceId: invitation.workspaceId },
        select: { userId: true },
    });
    await record({
        workspaceId: invitation.workspaceId,
        actorId: req.user.id,
        action: 'member:joined',
        targetTitle: req.user.name,
        detail: invitation.role,
        notify: membri.map((membro) => membro.userId),
    });

    res.status(201).json(membership);
});

module.exports = router;
