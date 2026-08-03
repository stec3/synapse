// dotenv/config va caricato per primo, prima di qualsiasi altro require: db.js
// e lib/auth.js leggono process.env nel momento in cui vengono importati, e se
// il file .env non e' ancora stato letto quelle variabili non esistono.
require('dotenv/config');

const http = require('http');

const app = require('./app');
const { attach } = require('./lib/realtime');

const PORT = process.env.PORT || 4000;

// Il server HTTP si crea a mano invece di usare app.listen() perche' il
// WebSocket deve agganciarsi allo stesso server: e' quello che gli permette di
// vivere sulla stessa porta dell'API, sull'indirizzo /ws.
const server = http.createServer(app);
attach(server);

server.listen(PORT, () => {
    console.log(`Synapse in ascolto su http://localhost:${PORT}`);
    console.log(`WebSocket su ws://localhost:${PORT}/ws`);
});
