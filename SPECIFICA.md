# Synapse — specifica

Questo documento è **autosufficiente**: descrive cosa deve essere Synapse e perché è fatto così, senza rimandare a note fuori dal repo. Serve a chi ci mette mano — Stefano o una sessione di Claude Code che non può leggere il vault Obsidian.

## Cos'è

Uno strumento di gestione progetti collaborativa: più persone, sullo stesso spazio, che vedono i cambiamenti l'una dell'altra mentre succedono. È il progetto più ambizioso del portfolio di Stefano, ed esiste per dimostrare che sa costruire un'applicazione full-stack completa, non una demo.

Il modello di riferimento è Trello. Le tre cose che lo rendono un progetto serio e non un esercizio sono i **permessi**, il **tempo reale** e il **fatto che i casi cattivi siano gestiti**.

## Le regole che non si negoziano

**Il server è l'unica autorità sui permessi.** Il client nasconde i pulsanti che non servono, ma è cortesia verso chi guarda, non protezione: ogni rotta ricontrolla per conto proprio. `client/src/lib/roles.ts` è una copia di comodo di `server/lib/roles.js`; se cambia uno, cambia l'altro.

**Chi non è membro riceve 404, non 403.** Un 403 confermerebbe che quel workspace esiste. Vale per workspace, board, liste e card.

**I permessi si dichiarano nella riga della rotta**, con `requirePermission('...')`, non dentro il corpo della funzione. Così si leggono insieme al percorso e non si possono dimenticare a metà.

**Niente password in chiaro, mai.** bcrypt a 12 giri, e il token di sessione in un cookie `httpOnly`, che il JavaScript della pagina non può leggere.

**Un errore rumoroso batte un fallimento silenzioso.** Se una richiesta non è valida, il server risponde e spiega. L'unica eccezione voluta è il registro attività: se non riesce a scrivere che una card è stata spostata, la card resta comunque spostata.

## Il modello dei dati

Dieci tabelle in `server/prisma/schema.prisma`:

`User` · `Workspace` · `Membership` · `Invitation` · `Board` · `List` · `Card` · `Comment` · `Activity` · `Notification`

Due decisioni da non rovesciare senza motivo:

**Il ruolo sta su `Membership`, non su `User`.** La stessa persona può essere owner del proprio workspace e viewer in quello di un altro: il ruolo descrive una relazione, non una persona. L'unicità di `(userId, workspaceId)` la impone il database.

**`Activity` copia dentro di sé il titolo della risorsa.** Non è ridondanza: una card cancellata non deve far sparire la riga che racconta che qualcuno l'aveva creata.

## I ruoli

| | viewer | member | admin | owner |
| --- | --- | --- | --- | --- |
| leggere il workspace | ✅ | ✅ | ✅ | ✅ |
| scrivere liste, card, commenti | | ✅ | ✅ | ✅ |
| creare e modificare board | | ✅ | ✅ | ✅ |
| eliminare board | | | ✅ | ✅ |
| invitare, cambiare ruoli, rimuovere membri | | | ✅ | ✅ |
| rinominare il workspace | | | ✅ | ✅ |
| eliminare il workspace | | | | ✅ |

Nessuno può cambiare il proprio ruolo, nessuno può toccare un membro di grado pari o superiore al proprio, e solo un owner può nominare un altro owner. L'ultimo owner non può abbandonare il workspace: resterebbe uno spazio che nessuno può amministrare.

## L'amministratore dell'istanza

`isAdmin` sull'utente è un livello **diverso** dai ruoli dei workspace: quelli dicono cosa puoi fare dentro uno spazio condiviso, questo dice che gestisci il server. Vede tutti gli iscritti, li sospende, li elimina.

**Si assegna solo da riga di comando** (`npm run admin -- promuovi email`), e non esiste nessuna rotta che lo cambi. Un endpoint capace di dare il grado di amministratore sarebbe il bersaglio più prezioso dell'applicazione, e nessuna quantità di controlli lo renderebbe sicuro quanto la sua assenza. Questa è una regola da non rovesciare.

Tre limiti che valgono sempre: nessuno amministra sé stesso (ci si chiuderebbe fuori), un amministratore non tocca un altro amministratore dall'interfaccia, e a chi non è amministratore l'area risponde **404** — non deve sapere che esiste.

Sospendere non cancella: il record resta, perché i commenti e le card di una persona hanno senso solo finché l'autore esiste. Ma il controllo su `disabledAt` sta in `loadUser`, cioè **a ogni richiesta**: un token già emesso vale per giorni, e limitarsi a bloccare il prossimo accesso lascerebbe dentro il sospeso fino alla scadenza.

## Gli inviti

Token da `crypto.randomBytes` (mai `Math.random`: un invito indovinabile è un ingresso libero), scadenza a sette giorni, **nominativi** — girare il link a un altro indirizzo non funziona — e consumati al primo uso.

Non c'è servizio di posta: **il link si consegna a mano**, e l'app lo dichiara invece di fingere una email inviata. Vale anche per le notifiche, che vivono dentro l'app.

## Il tempo reale

WebSocket sulla stessa porta dell'API, all'indirizzo `/ws`, autenticato con lo stesso cookie. Una stanza per board. Il permesso si ricontrolla quando un client chiede di ascoltare: senza, chiunque abbia un account potrebbe mettersi in ascolto della board di un altro conoscendone l'id.

Il mittente è escluso dalla trasmissione, perché ha già aggiornato il proprio schermo in modo ottimistico. **L'esclusione è per utente e non per connessione**: è il motivo per cui due schede della stessa persona non si sincronizzano tra loro. È una limitazione dichiarata nel README, non un difetto da scoprire.

Eventi: `presence`, `board:updated`, `board:deleted`, `list:created`, `list:updated`, `list:deleted`, `card:created`, `card:updated`, `card:moved`, `card:deleted`, `comment:created`, `comment:deleted`.

## Le scritture sono ottimistiche

Il client cambia lo schermo subito e manda la chiamata dopo; se il server rifiuta, ricarica e mostra l'errore. È il compromesso giusto per un'app dove l'attesa di una risposta a ogni clic si sentirebbe come lentezza.

Le **posizioni le decide il server**, mai il client: due schede aperte insieme proporrebbero lo stesso numero. Spostare una card è una transazione sola — chiudere il buco che lascia, aprire lo spazio dove arriva, spostarla — perché a metà strada la board non deve mai avere due card nella stessa posizione.

## Come si prova

```bash
cd server && npm test
```

23 test contro il server HTTP e WebSocket vero, su un `test.db` ricreato da zero a ogni giro. Coprono i casi buoni e soprattutto quelli cattivi. **Un cambiamento ai permessi, agli inviti o al tempo reale non si considera finito finché i test non passano.**

## Cosa resta fuori, di proposito

**PostgreSQL.** SQLite basta per una macchina sola. Serve prima di far girare più di un'istanza, perché le stanze del tempo reale vivono nella memoria di un processo.

**L'invio delle email.** Aggiunge un servizio esterno e una configurazione per una cosa che oggi si risolve copiando un link.

**L'assistente AI.** Richiede una chiave API a pagamento su un repo pubblico: è un impegno di natura diversa da tutto il resto, e va deciso a parte.
