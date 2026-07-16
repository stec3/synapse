# Synapse

[English](README.md) · **Italiano**

Gestione progetti collaborativa in tempo reale per team — bacheche, liste e schede sincronizzate su ogni client. Un workspace full-stack nello spirito di Trello e Linear.

> **Stato:** sviluppo iniziale. L'elenco di funzionalità qui sotto descrive il prodotto finale; vedi [Stato del progetto](#stato-del-progetto) per ciò che esiste già.

## Funzionalità

- **Workspace e team** — crea workspace e invita membri.
- **Ruoli e permessi** — livelli di accesso owner, admin, member e viewer.
- **Bacheche kanban** — organizza il lavoro in liste e schede, con riordino drag-and-drop.
- **Collaborazione in tempo reale** — le modifiche si propagano dal vivo a ogni client connesso, con presenza online.
- **Commenti e attività** — thread di discussione sulle schede, feed delle attività e notifiche.
- **Assistente AI** — genera task da un prompt, riassumi le bacheche, suggerisci priorità.
- **Interfaccia curata** — pulita, accessibile e responsive, con tema chiaro e scuro.
- **Fondamenta production-grade** — test automatici, CI e deploy containerizzato.

## Stack tecnologico

| Ambito | Attuale | Previsto |
| --- | --- | --- |
| Frontend | — | React, Vite, Tailwind CSS |
| Backend | Node.js, Express | Express, WebSocket, layer di autenticazione |
| Database | SQLite (via Prisma) | PostgreSQL (via Prisma) |
| Real-time | — | WebSocket (Socket.IO) |
| Autenticazione | — | JWT, hashing delle password |
| AI | — | integrazione con un LLM |
| Qualità | — | Vitest, Playwright, GitHub Actions, Docker |

## Architettura

Monorepo diviso in due parti deployabili in modo indipendente, che comunicano via HTTP (e, in futuro, WebSocket):

```
client/ (React)  ──HTTP / WebSocket──▶  server/ (Express API)  ──Prisma──▶  database
```

- `server/` — l'API: logica di business e accesso ai dati.
- `client/` — l'interfaccia web che consuma l'API (non ancora implementata).

## Come iniziare

Requisiti: Node.js 20+.

```bash
cd server
npm install
npm run dev
```

L'API gira su `http://localhost:4000`. Health check: `http://localhost:4000/api/health`.

Variabili d'ambiente — crea `server/.env`:

```
DATABASE_URL="file:./dev.db"
```

## Stato del progetto

Implementato:

- Server Express modulare — `app.js` (applicazione e rotte) e `index.js` (avvio).
- `GET /api/health` — health check in JSON.
- Auto-reload in sviluppo tramite nodemon.
- Prisma configurato su un database SQLite locale (modello dati da definire).

Non ancora implementato: modelli del database, autenticazione, frontend, layer real-time, test.

## Roadmap

- [x] Fondamenta del backend (Express, struttura modulare, health check)
- [x] Setup di Prisma + SQLite
- [ ] Modello dati (User, Workspace, Board, List, Card, Comment)
- [ ] Prima migrazione e layer di accesso ai dati
- [ ] Autenticazione (registrazione, login, ruoli)
- [ ] API CRUD per bacheche, liste e schede
- [ ] Frontend React (Vite + Tailwind)
- [ ] Collaborazione in tempo reale (WebSocket)
- [ ] Commenti, feed attività, notifiche
- [ ] Assistente AI
- [ ] Test automatici + CI
- [ ] Deploy (migrazione a PostgreSQL)

## Licenza

Da definire.
