const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const prisma = require('../db');
const { can } = require('./roles');

const COOKIE_NAME = 'synapse_token';
const TOKEN_LIFETIME = '7d';

// In sviluppo si parte comunque; in produzione un segreto mancante deve
// fermare l'avvio, non generare token firmati con una stringa prevedibile.
const SECRET = process.env.JWT_SECRET || (() => {
    if (process.env.NODE_ENV === 'production') {
        throw new Error('JWT_SECRET mancante: senza, i token sarebbero falsificabili.');
    }
    return 'sviluppo-non-usare-in-produzione';
})();

class HttpError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

/* -------------------------------------------------------------------------
 * Password
 * ---------------------------------------------------------------------- */

// 12 giri di bcrypt: abbastanza lento da rendere impraticabile provare
// miliardi di password, abbastanza veloce da non far aspettare chi entra.
// Il "sale" lo genera bcrypt da solo e finisce dentro l'hash, quindi due
// utenti con la stessa password hanno hash diversi.
const hashPassword = (password) => bcrypt.hash(password, 12);
const verifyPassword = (password, hash) => bcrypt.compare(password, hash);

/* -------------------------------------------------------------------------
 * Token
 * ---------------------------------------------------------------------- */

function issueToken(res, user) {
    const token = jwt.sign({ sub: user.id }, SECRET, { expiresIn: TOKEN_LIFETIME });

    res.cookie(COOKIE_NAME, token, {
        // httpOnly: il JavaScript della pagina non puo' leggerlo. E' la
        // differenza tra "uno script iniettato ruba la sessione" e "non puo'".
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        maxAge: 7 * 24 * 60 * 60 * 1000,
    });
}

const clearToken = (res) => res.clearCookie(COOKIE_NAME);

/* -------------------------------------------------------------------------
 * Middleware
 * ---------------------------------------------------------------------- */

/** Mette req.user se il cookie contiene un token valido. Non blocca nessuno. */
async function loadUser(req, res, next) {
    const token = req.cookies?.[COOKIE_NAME];
    if (!token) return next();

    try {
        const { sub } = jwt.verify(token, SECRET);
        const user = await prisma.user.findUnique({
            where: { id: sub },
            select: {
                id: true, email: true, name: true, createdAt: true,
                isAdmin: true, disabledAt: true,
            },
        });

        // Un account sospeso ha in mano un token ancora valido per giorni: se
        // ci si limitasse a impedire il prossimo accesso, resterebbe dentro
        // fino alla scadenza. Il controllo va qui, a ogni richiesta.
        if (user && !user.disabledAt) {
            req.user = user;
        } else if (user) {
            clearToken(res);
        }
    } catch {
        // Token scaduto o manomesso: si prosegue da anonimi e si toglie il
        // cookie, cosi' il browser smette di rimandarlo a ogni richiesta.
        clearToken(res);
    }
    next();
}

/** Blocca chi non ha fatto accesso. */
function requireUser(req, res, next) {
    if (!req.user) return next(new HttpError(401, 'Devi accedere.'));
    next();
}

/**
 * Blocca chi non amministra l'istanza.
 *
 * E' un livello diverso dai ruoli dei workspace: quelli dicono cosa puoi fare
 * dentro uno spazio condiviso, questo dice che gestisci il server. Risponde
 * 404 e non 403 per la stessa ragione dei workspace: a chi non e'
 * amministratore non serve sapere che esiste un'area di amministrazione.
 */
function requireAdmin(req, res, next) {
    if (!req.user) return next(new HttpError(401, 'Devi accedere.'));
    if (!req.user.isAdmin) return next(new HttpError(404, 'Non trovato.'));
    next();
}

/**
 * Verifica che l'utente appartenga al workspace e abbia il permesso richiesto.
 *
 * Restituisce un middleware invece di essere chiamato dentro ogni rotta: cosi'
 * il permesso e' dichiarato nella definizione della rotta, dove si legge
 * insieme al percorso, e non puo' essere dimenticato in mezzo al codice.
 */
function requirePermission(permission) {
    return async (req, res, next) => {
        try {
            // req.body?. e non req.body.: una GET non ha corpo, quindi in
            // Express 5 req.body resta undefined e leggerlo direttamente
            // fa cadere ogni rotta che risolve il workspace da una risorsa.
            const workspaceId = req.params.workspaceId || req.body?.workspaceId || req.workspaceId;
            if (!workspaceId) throw new HttpError(400, 'Manca workspaceId.');

            const membership = await prisma.membership.findUnique({
                where: { userId_workspaceId: { userId: req.user.id, workspaceId } },
            });

            // 404 e non 403: a chi non e' membro non si rivela nemmeno che
            // quel workspace esiste.
            if (!membership) throw new HttpError(404, 'Workspace non trovato.');

            if (!can(membership.role, permission)) {
                throw new HttpError(403, `Il tuo ruolo (${membership.role}) non permette questa azione.`);
            }

            req.membership = membership;
            req.workspaceId = workspaceId;
            next();
        } catch (error) {
            next(error);
        }
    };
}

module.exports = {
    COOKIE_NAME,
    HttpError,
    hashPassword,
    verifyPassword,
    issueToken,
    clearToken,
    loadUser,
    requireUser,
    requireAdmin,
    requirePermission,
};
