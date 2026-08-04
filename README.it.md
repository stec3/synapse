# Synapse

[English](README.md) · **Italiano**

Gestione progetti collaborativa in tempo reale: workspace condivisi, board in stile Kanban, ruoli e permessi, discussione su ogni card, e modifiche che arrivano a tutti i client aperti nel momento in cui succedono.

## Cosa fa

- **Workspace** — crea spazi condivisi, invita persone, gestisci chi fa parte di cosa.
- **Ruoli e permessi** — owner, admin, member e viewer, verificati dal server su ogni rotta.
- **Inviti** — link firmati, monouso, nominativi, che scadono dopo sette giorni.
- **Board Kanban** — liste e card, con trascinamento dentro e tra le liste.
- **Discussione sulle card** — descrizione e commenti su ogni scheda.
- **Tempo reale** — una stanza WebSocket per board: modifiche, commenti e presenze compaiono senza ricaricare.
- **Presenza** — chi sta guardando la board in questo momento.
- **Registro attività** — cosa è successo nel workspace, in ordine di tempo.
- **Notifiche** — posta in arrivo dentro l'app per le cose che ti riguardano: risposte sulle card che segui, cambi di ruolo, nuovi membri.
- **Tema chiaro e scuro** — la prima volta segue il sistema, poi ricorda la tua scelta.
- **Installabile** — è una PWA: da Safari o Chrome la aggiungi alla home e si apre a schermo pieno, con la sua icona, come un'app.
- **Area di amministrazione** — chi gestisce l'istanza vede tutti gli iscritti, li sospende o li elimina. Il grado si assegna solo da riga di comando.
- **Autenticazione** — password protette con bcrypt e JWT dentro un cookie `httpOnly`.

## Stack

| Area | Scelta |
| --- | --- |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, dnd-kit, React Router |
| Backend | Node.js, Express 5 |
| Database | SQLite con Prisma 7 |
| Tempo reale | `ws`, sulla stessa porta del server HTTP |
| Autenticazione | JWT in un cookie `httpOnly`, bcrypt |
| Test | Vitest contro il server vero e un database usa e getta |
| CI/Deploy | GitHub Actions, Docker |

## Com'è fatto

Un monorepo di due parti che si parlano via HTTP e WebSocket:

```
client/ (React)  ──HTTP + WebSocket──▶  server/ (Express)  ──Prisma──▶  SQLite
```

La spina dorsale è il livello dei permessi. `server/lib/roles.js` dichiara una volta sola cosa può fare ogni ruolo; `requirePermission` si scrive nella definizione della rotta, così il permesso richiesto si legge insieme al percorso invece di stare sepolto dentro una funzione. Chi non è membro riceve **404 e non 403**: non deve nemmeno sapere che quel workspace esiste.

Il WebSocket vive sulla stessa porta del server HTTP e si autentica con lo stesso cookie dell'API, poi ricontrolla l'appartenenza quando un client chiede di ascoltare una board.

Il registro attività è una tabella, non una vista calcolata dagli altri dati: le modifiche cancellano lo stato precedente, quindi una card spostata e poi eliminata non lascerebbe traccia di essere mai esistita.

## Come si avvia

Serve Node.js 20 o superiore.

```bash
git clone https://github.com/stec3/synapse.git && cd synapse
```

Crea `server/.env`:

```
DATABASE_URL="file:./dev.db"
JWT_SECRET="una-stringa-lunga-e-casuale"
```

Poi, in due terminali:

```bash
cd server && npm install && npx prisma migrate dev && npm run dev
```

```bash
cd client && npm install && npm run dev
```

Il client gira su `http://localhost:5173` e inoltra `/api` e `/ws` all'API sulla porta 4000.

### Diventare amministratore

Registrati normalmente dall'app, poi:

```bash
cd server && npm run admin -- promuovi tu@esempio.it
```

Le altre azioni sono `elenco` e `revoca`. Non esiste nessuna rotta che assegni questo grado: per darlo bisogna avere accesso al server, ed è il motivo per cui non c'è un pulsante da nessuna parte.

### Con Docker

Un contenitore solo: Express serve anche il client compilato, quindi una porta sola e niente CORS.

```bash
JWT_SECRET="una-stringa-lunga-e-casuale" docker compose up --build
```

L'app risponde su `http://localhost:4000`; il database vive in un volume, così ricostruire l'immagine non cancella i dati.

### I test

```bash
cd server && npm test
```

23 test sul server HTTP e WebSocket vero, su un `test.db` ricreato da zero a ogni giro. Coprono anche i casi cattivi: un invito girato a un altro indirizzo, un invito riusato, un viewer che prova a scrivere, un estraneo che prova ad ascoltare la board di qualcun altro.

## Il modello dei dati

Dieci tabelle: `User`, `Workspace`, `Membership`, `Invitation`, `Board`, `List`, `Card`, `Comment`, `Activity`, `Notification`.

Il ruolo sta su `Membership` e non su `User`: la stessa persona può essere owner del proprio workspace e viewer in quello di un altro, quindi il ruolo descrive una relazione, non una persona. L'unicità di `(userId, workspaceId)` la impone il database, non un controllo nel codice che prima o poi qualcuno dimenticherà di scrivere.

## Limiti attuali

- **Gli inviti si consegnano a mano.** Non c'è un servizio di posta, quindi l'app ti dà il link da copiare invece di far finta di aver mandato una email. Le notifiche vivono dentro l'app per lo stesso motivo.
- **Le altre schede della stessa persona non si sincronizzano.** La trasmissione esclude il mittente per utente e non per connessione, quindi due browser collegati con lo stesso account non si aggiornano a vicenda. Tra persone diverse funziona.
- **SQLite, processo singolo.** Va bene su una macchina; per farne girare più di una serve PostgreSQL, perché le stanze del tempo reale vivono nella memoria di un processo solo.

## Cosa manca

- PostgreSQL, per poter avere più di un'istanza
- Invio email per inviti e notifiche
- Un assistente AI (creare task da una descrizione, riassumere una board) — non costruito di proposito: richiede una chiave API a pagamento, che è un impegno di natura diversa da tutto il resto

## Licenza

MIT — vedi [LICENSE](LICENSE).
