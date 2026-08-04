# Synapse

**English** · [Italiano](README.it.md)

Real-time collaborative project management — shared workspaces, Kanban boards, roles and permissions, discussion on every card, and changes that reach every open client the moment they happen.

## Features

- **Workspaces** — create workspaces, invite people, manage who belongs to what.
- **Roles and permissions** — owner, admin, member and viewer, enforced server-side on every route.
- **Invitations** — signed, single-use, name-bound links that expire after seven days.
- **Kanban boards** — lists and cards, drag-and-drop within and between lists.
- **Card discussion** — description and threaded comments on every card.
- **Real-time collaboration** — a WebSocket room per board: edits, comments and who-is-here appear without a refresh.
- **Presence** — see who is looking at the board right now.
- **Activity feed** — what happened in the workspace, in order.
- **Notifications** — in-app inbox for the things addressed to you: replies on cards you follow, role changes, new members.
- **Light and dark theme** — follows the system the first time, then remembers your choice.
- **Installable** — it is a PWA: add it to your home screen from Safari or Chrome and it opens full-screen, with its own icon, like an app.
- **Admin area** — whoever runs the instance sees every registered user and can suspend or delete them. The grade is granted only from the command line.
- **Authentication** — bcrypt password hashing and a JWT in an `httpOnly` cookie.

## Tech stack

| Area | Choice |
| --- | --- |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, dnd-kit, React Router |
| Backend | Node.js, Express 5 |
| Database | SQLite via Prisma 7 |
| Real-time | `ws`, sharing the HTTP server's port |
| Auth | JWT in an `httpOnly` cookie, bcrypt |
| Tests | Vitest against the real server and a throwaway database |
| CI/Deploy | GitHub Actions, Docker |

## Architecture

A monorepo of two parts that talk over HTTP and WebSocket:

```
client/ (React)  ──HTTP + WebSocket──▶  server/ (Express)  ──Prisma──▶  SQLite
```

The permission layer is the backbone. `server/lib/roles.js` declares once what each role may do; `requirePermission` is stated in the route definition, so the required permission is read alongside the path instead of being buried in a handler. Someone who is not a member gets **404 rather than 403** — they should not learn that the workspace exists.

The WebSocket shares the HTTP server's port and authenticates with the same cookie as the API, then re-checks membership when a client asks to watch a board.

The activity log is a table, not a view computed from the other data: edits destroy the previous state, so a card that was moved and then deleted would leave no trace of ever having existed.

## Getting started

Requirements: Node.js 20+.

```bash
git clone https://github.com/stec3/synapse.git && cd synapse
```

Create `server/.env`:

```
DATABASE_URL="file:./dev.db"
JWT_SECRET="a-long-random-string"
```

Then, in two terminals:

```bash
cd server && npm install && npx prisma migrate dev && npm run dev
```

```bash
cd client && npm install && npm run dev
```

The client runs on `http://localhost:5173` and proxies `/api` and `/ws` to the API on port 4000.

### Becoming an admin

Register normally from the app, then:

```bash
cd server && npm run admin -- promuovi you@example.com
```

The other actions are `elenco` (list) and `revoca` (revoke). No route grants this grade: to give it you need access to the server, which is exactly why there is no button anywhere.

### With Docker

One container: Express serves the compiled client, so there is a single port and no CORS.

```bash
JWT_SECRET="a-long-random-string" docker compose up --build
```

The app is on `http://localhost:4000`; the database lives in a named volume, so rebuilding the image does not erase it.

### Tests

```bash
cd server && npm test
```

23 tests over the real HTTP and WebSocket server, on a `test.db` recreated from scratch each run. They cover the hostile cases too: an invitation forwarded to a different address, an invitation reused, a viewer trying to write, a stranger trying to listen to someone else's board.

## Data model

Ten tables: `User`, `Workspace`, `Membership`, `Invitation`, `Board`, `List`, `Card`, `Comment`, `Activity`, `Notification`.

The role lives on `Membership`, not on `User`: the same person can be the owner of their own workspace and a viewer in someone else's, so the role describes a relationship rather than a person. Uniqueness of `(userId, workspaceId)` is enforced by the database, not by a check in code that will eventually be forgotten.

## Current limitations

- **Invitations are delivered by hand.** There is no mail service, so the app gives you the link to copy rather than pretending an email went out. Notifications live in the app for the same reason.
- **A user's own other tabs do not sync.** Broadcasts exclude the sender by user, not by connection, so two browsers logged in as the same person will not update each other. Collaboration between different people works.
- **SQLite, single process.** Fine for one machine; a move to PostgreSQL is required before running more than one server instance, because the WebSocket rooms live in the memory of a single process.

## Roadmap

- PostgreSQL, so more than one instance can run at once
- Email delivery for invitations and notifications
- An AI assistant (generate tasks from a prompt, summarise a board) — deliberately not built yet: it needs a paid API key, which is a different kind of commitment from everything above

## License

MIT — see [LICENSE](LICENSE).
