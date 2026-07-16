# synapse

> ⚠️ Progetto in fase di sviluppo (work in progress). Struttura e funzionalità sono ancora in evoluzione.

## Cos'è

Applicazione web composta da un backend e un frontend separati (monorepo con cartelle `server` e `client`).

## Stato attuale

### Server (`/server`)

- Node.js con [Express](https://expressjs.com/) come framework HTTP
- [Prisma](https://www.prisma.io/) come ORM, con database SQLite (`dev.db`) in locale
- Endpoint disponibili:
  - `GET /api/health` — health check del servizio
- Il server si avvia sulla porta `4000`

### Client (`/client`)

- Cartella predisposta per il frontend (basato su [Vite](https://vitejs.dev/)), non ancora implementato

## Avvio del progetto (server)

```bash
cd server
npm install
npm run dev
```

Il server sarà disponibile su `http://localhost:4000`.

### Variabili d'ambiente

Nella cartella `server` crea un file `.env` con:

```
DATABASE_URL="file:./dev.db"
```

## Roadmap

- [ ] Implementare il client
- [ ] Definire lo schema dati (Prisma) oltre alla configurazione base
- [ ] Aggiungere test
