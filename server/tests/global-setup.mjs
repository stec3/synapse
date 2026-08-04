import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const qui = path.dirname(fileURLToPath(import.meta.url));
const server = path.join(qui, '..');

/**
 * Prepara un database vuoto prima della suite.
 *
 * I test non toccano dev.db: girano su test.db, ricreato da zero ogni volta.
 * Un test che parte da un database gia' pieno passa o fallisce a seconda di
 * cosa c'era dentro, ed e' il modo piu' rapido di smettere di fidarsi dei test.
 */
export default function setup() {
    const database = path.join(server, 'test.db');

    for (const file of [database, `${database}-journal`]) {
        if (fs.existsSync(file)) fs.unlinkSync(file);
    }

    // migrate deploy e non migrate dev: applica le migrazioni esistenti e
    // basta, senza chiedere niente e senza inventarne di nuove. E' quello che
    // serve sia qui sia su un server vero.
    execSync('npx prisma migrate deploy', {
        cwd: server,
        env: { ...process.env, DATABASE_URL: 'file:./test.db' },
        stdio: 'pipe',
    });
}
