const prisma = require('../db');

/**
 * Il registro di cosa e' successo, e le notifiche che ne derivano.
 *
 * Ogni scrittura che cambia qualcosa di visibile chiama record(). Una riga di
 * attivita' e' condivisa da tutto il workspace; le notifiche sono copie
 * indirizzate, una per destinatario, perche' ognuno le legge per conto suo.
 *
 * Il titolo della risorsa viene copiato dentro la riga invece di essere letto
 * al momento della lettura: una card cancellata non deve far sparire la riga
 * che racconta che qualcuno l'aveva creata.
 */

/**
 * @param {object} evento
 * @param {string[]} evento.notify id degli utenti da avvisare; l'autore viene
 *   comunque escluso, perche' sa gia' cosa ha fatto.
 */
async function record({
    workspaceId,
    actorId,
    action,
    targetTitle,
    detail = '',
    boardId = null,
    cardId = null,
    notify = [],
}) {
    try {
        const destinatari = [...new Set(notify)].filter((id) => id && id !== actorId);

        await prisma.activity.create({
            data: {
                workspaceId,
                actorId,
                action,
                targetTitle: String(targetTitle).slice(0, 200),
                detail: String(detail).slice(0, 200),
                boardId,
                cardId,
                notifications: destinatari.length
                    ? { create: destinatari.map((userId) => ({ userId })) }
                    : undefined,
            },
        });
    } catch (error) {
        // Il registro non deve mai far fallire l'azione dell'utente: se non si
        // riesce a scrivere che una card e' stata spostata, la card resta
        // comunque spostata. Si annota e si prosegue.
        console.error('registro attivita\' non scritto:', error.message);
    }
}

/** Chi ha gia' partecipato a una card: autore dei commenti precedenti. */
async function partecipantiCard(cardId) {
    const commenti = await prisma.comment.findMany({
        where: { cardId },
        select: { authorId: true },
        distinct: ['authorId'],
    });
    return commenti.map((commento) => commento.authorId);
}

module.exports = { record, partecipantiCard };
