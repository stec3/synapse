const express = require('express');

const prisma = require('../db');
const {
    HttpError, hashPassword, verifyPassword, issueToken, clearToken, requireUser,
} = require('../lib/auth');
const validate = require('../lib/validate');

const router = express.Router();

const publicUser = { id: true, email: true, name: true, createdAt: true, isAdmin: true };

// POST /api/auth/register — crea l'account e apre subito la sessione.
router.post('/register', async (req, res) => {
    const email = validate.email(req.body.email);
    const name = validate.text(req.body.name, 'name', { max: 80 });
    const password = validate.password(req.body.password);

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) throw new HttpError(409, 'Esiste gia\' un account con questa email.');

    const user = await prisma.user.create({
        data: { email, name, passwordHash: await hashPassword(password) },
        select: publicUser,
    });

    // Registrarsi e poi dover fare l'accesso a mano e' un passaggio inutile:
    // l'identita' e' appena stata dimostrata creando l'account.
    issueToken(res, user);
    res.status(201).json(user);
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
    const email = validate.email(req.body.email);
    const password = validate.password(req.body.password);

    const user = await prisma.user.findUnique({ where: { email } });

    // Lo stesso messaggio sia per email inesistente sia per password
    // sbagliata: distinguerli direbbe a un estraneo quali indirizzi sono
    // registrati, che e' gia' meta' del lavoro per attaccarli.
    const ok = user && (await verifyPassword(password, user.passwordHash));
    if (!ok) throw new HttpError(401, 'Email o password non corretti.');

    // La sospensione si dice apertamente: chi ha la password giusta merita di
    // sapere che l'account esiste ma e' stato bloccato, invece di credere di
    // sbagliare a digitare.
    if (user.disabledAt) throw new HttpError(403, 'Questo account è stato sospeso.');

    issueToken(res, user);
    res.json({
        id: user.id,
        email: user.email,
        name: user.name,
        createdAt: user.createdAt,
        isAdmin: user.isAdmin,
    });
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
    clearToken(res);
    res.status(204).end();
});

// GET /api/auth/me — chi sono, secondo il cookie che ho mandato.
router.get('/me', requireUser, (req, res) => {
    res.json(req.user);
});

module.exports = router;
