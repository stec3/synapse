# Synapse

**English** · [Italiano](README.it.md)

Real-time collaborative project management for teams — boards, lists and cards that stay in sync across every client. A full-stack workspace in the spirit of Trello and Linear.

> **Status:** early development. The feature set below describes the target product; see [Project status](#project-status) for what currently exists.

## Features

- **Workspaces & teams** — create workspaces and invite members.
- **Roles & permissions** — owner, admin, member and viewer access levels.
- **Kanban boards** — organise work into lists and cards, with drag-and-drop reordering.
- **Real-time collaboration** — changes propagate live to every connected client, with online presence.
- **Comments & activity** — discussion threads on cards, an activity feed and notifications.
- **AI assistant** — generate tasks from a prompt, summarise boards, suggest priorities.
- **Refined UI** — clean, accessible, responsive interface with light and dark themes.
- **Production-grade foundations** — automated tests, CI and containerised deployment.

## Tech stack

| Area | Current | Planned |
| --- | --- | --- |
| Frontend | — | React, Vite, Tailwind CSS |
| Backend | Node.js, Express | Express, WebSocket, auth layer |
| Database | SQLite (via Prisma) | PostgreSQL (via Prisma) |
| Real-time | — | WebSocket (Socket.IO) |
| Auth | — | JWT, password hashing |
| AI | — | LLM integration |
| Quality | — | Vitest, Playwright, GitHub Actions, Docker |

## Architecture

A monorepo split into two independently deployable parts that communicate over HTTP (and, later, WebSocket):

```
client/ (React)  ──HTTP / WebSocket──▶  server/ (Express API)  ──Prisma──▶  database
```

- `server/` — the API: business logic and data access.
- `client/` — the web interface consuming the API (not yet implemented).

## Getting started

Requirements: Node.js 20+.

```bash
cd server
npm install
npm run dev
```

The API runs on `http://localhost:4000`. Health check: `http://localhost:4000/api/health`.

Environment variables — create `server/.env`:

```
DATABASE_URL="file:./dev.db"
```

## Project status

Implemented:

- Modular Express server — `app.js` (application and routes) and `index.js` (bootstrap).
- `GET /api/health` — JSON health check.
- Development auto-reload via nodemon.
- Prisma configured against a local SQLite database (data model pending).

Not yet implemented: database models, authentication, frontend, real-time layer, tests.

## Roadmap

- [x] Backend foundation (Express, modular structure, health check)
- [x] Prisma + SQLite setup
- [ ] Data model (User, Workspace, Board, List, Card, Comment)
- [ ] First migration and data-access layer
- [ ] Authentication (registration, login, roles)
- [ ] CRUD API for boards, lists and cards
- [ ] React frontend (Vite + Tailwind)
- [ ] Real-time collaboration (WebSocket)
- [ ] Comments, activity feed, notifications
- [ ] AI assistant
- [ ] Automated tests + CI
- [ ] Deployment (migration to PostgreSQL)

## License

TBD.
