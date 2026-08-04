# Synapse in un contenitore solo.
#
# Server e client non sono due immagini: in produzione l'Express serve anche il
# client compilato (vedi app.js), quindi un processo, una porta, niente CORS e
# niente reverse proxy da configurare per farli parlare.

# --- 1. Il client -----------------------------------------------------------
FROM node:22 AS client
WORKDIR /app/client

# Prima i manifest e poi il codice: se le dipendenze non cambiano, Docker
# riusa il livello dell'installazione invece di riscaricare tutto a ogni
# modifica di un componente.
COPY client/package*.json ./
RUN npm ci

COPY client/ ./
RUN npm run build

# --- 2. Le dipendenze del server -------------------------------------------
FROM node:22 AS server-deps
WORKDIR /app/server

# better-sqlite3 è un modulo nativo: va compilato, e qui ci sono gli strumenti
# per farlo. L'immagine finale è slim e non li avrebbe.
COPY server/package*.json ./
RUN npm ci --omit=dev

COPY server/prisma ./prisma
COPY server/prisma.config.ts ./
RUN npx prisma generate

# --- 3. L'immagine finale ---------------------------------------------------
FROM node:22-slim
WORKDIR /app/server

ENV NODE_ENV=production
ENV PORT=4000
ENV DATABASE_URL=file:/data/synapse.db

COPY --from=server-deps /app/server/node_modules ./node_modules
COPY --from=server-deps /app/server/generated ./generated
COPY server/ ./
COPY --from=client /app/client/dist ../client/dist

# Il database sta in un volume e non nel contenitore: senza, ogni
# aggiornamento dell'immagine cancellerebbe tutti i dati.
VOLUME /data

EXPOSE 4000

# Le migrazioni si applicano all'avvio: un contenitore appena creato deve
# trovare le tabelle, non un database vuoto e un errore al primo accesso.
CMD ["sh", "-c", "npx prisma migrate deploy && node index.js"]
