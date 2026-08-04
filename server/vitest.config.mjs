import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        // Qui e non dentro i test: db.js legge DATABASE_URL nel momento in cui
        // viene importato, e gli import vengono eseguiti prima di qualsiasi
        // riga del file. Impostarla nel test sarebbe sempre troppo tardi, e i
        // test finirebbero per scrivere dentro dev.db.
        env: {
            DATABASE_URL: 'file:./test.db',
            JWT_SECRET: 'segreto-di-prova',
        },
        globalSetup: './tests/global-setup.mjs',
        // I test parlano tutti allo stesso database SQLite: farli girare in
        // parallelo significherebbe farli inciampare l'uno nell'altro.
        fileParallelism: false,
        testTimeout: 15000,
    },
});
