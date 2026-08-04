const express = require('express');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const path = require('path');

const { HttpError, loadUser } = require('./lib/auth');

const app = express();

// credentials: true e origine esplicita, non "*": il cookie di sessione viaggia
// solo se il server dichiara da quale origine accetta richieste autenticate.
// Con l'asterisco il browser rifiuta di mandare i cookie.
app.use(cors({
    origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
    credentials: true,
}));

// Senza questi due, req.body e req.cookies sarebbero undefined: Express non
// legge da solo ne' il corpo JSON ne' i cookie.
app.use(express.json());
app.use(cookieParser());

// Mette req.user quando il cookie e' valido. Va prima delle rotte, cosi' ogni
// gestore trova gia' pronta l'identita' di chi sta chiamando.
app.use(loadUser);

app.get('/api/health', (req, res) => {
    res.json({
        status: 'ok',
        service: 'synapse',
        timestamp: new Date().toISOString(),
    });
});

app.use('/api/auth', require('./routes/auth'));
app.use('/api/workspaces', require('./routes/workspaces'));
app.use('/api/invitations', require('./routes/invitations'));
app.use('/api/boards', require('./routes/boards'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api', require('./routes/comments'));
app.use('/api', require('./routes/content'));

// In produzione il client compilato viene servito da qui: un solo processo, un
// solo indirizzo, niente CORS. In sviluppo la cartella non esiste e questo
// blocco non fa nulla.
const clientBuild = path.join(__dirname, '..', 'client', 'dist');
app.use(express.static(clientBuild));

// Qualsiasi percorso che non sia /api restituisce la pagina del client: e' il
// client a decidere cosa mostrare. Senza, ricaricare su una rotta interna
// darebbe 404.
app.get(/^(?!\/api).*/, (req, res, next) => {
    res.sendFile(path.join(clientBuild, 'index.html'), (error) => {
        if (error) next();
    });
});

// Gestore di errori: deve avere quattro parametri, e' cosi' che Express lo
// riconosce come tale. Va registrato per ultimo, dopo tutte le rotte.
app.use((error, req, res, next) => {
    const status = error instanceof HttpError ? error.status : 500;

    // Gli errori attesi (dati non validi, permessi mancanti) non sporcano il
    // log: sono risposte, non guasti. Gli altri si stampano, perche' sono bug.
    if (status === 500) console.error(error);

    res.status(status).json({
        error: status === 500 ? 'Errore interno del server.' : error.message,
    });
});

module.exports = app;
