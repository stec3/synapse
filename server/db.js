const { PrismaClient } = require('./generated/prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');

// In Prisma 7 il client non sa piu' da solo dove sta il database: si passa un
// adapter, cioe' il pezzo che parla davvero con SQLite. L'URL vive in .env,
// come per qualsiasi altra configurazione che cambia tra il tuo Mac e un
// server vero.
const adapter = new PrismaBetterSqlite3({
    url: process.env.DATABASE_URL || 'file:./dev.db',
});

// Una sola istanza per tutto il processo. Crearne una per richiesta aprirebbe
// una connessione nuova ogni volta, e dopo qualche centinaio di richieste il
// database smetterebbe di rispondere.
const prisma = new PrismaClient({ adapter });

module.exports = prisma;
