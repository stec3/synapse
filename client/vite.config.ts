import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // Il service worker si aggiorna da solo: senza, chi ha installato l'app
      // resterebbe su una versione vecchia finché non la disinstalla, che è il
      // modo più veloce di ricevere segnalazioni di bug già corretti.
      registerType: 'autoUpdate',

      manifest: {
        name: 'Synapse',
        short_name: 'Synapse',
        description: 'Gestione progetti collaborativa in tempo reale.',
        lang: 'it',
        start_url: '/',
        // standalone: aperta dalla home non mostra la barra degli indirizzi,
        // ed è quello che la fa sembrare un'app invece di un sito.
        display: 'standalone',
        background_color: '#0f172a',
        theme_color: '#0f172a',
        icons: [
          { src: '/icona-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icona-512.png', sizes: '512x512', type: 'image/png' },
          // maskable: Android ritaglia l'icona nella forma del suo tema, e
          // senza una versione con i margini giusti taglierebbe il disegno.
          { src: '/icona-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },

      workbox: {
        // Si mette in cache solo il guscio dell'applicazione. Le chiamate a
        // /api e /ws non si toccano: una risposta autenticata salvata in cache
        // finirebbe per essere mostrata a chi entra dopo di te.
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
        navigateFallbackDenylist: [/^\/api/, /^\/ws/],
        runtimeCaching: [],
      },

      // In sviluppo il service worker resta spento: intercetterebbe le
      // richieste e renderebbe difficile capire se un problema è del codice o
      // di una versione vecchia rimasta in cache.
      devOptions: { enabled: false },
    }),
  ],
  server: {
    port: 5173,
    // In sviluppo il client gira su 5173 e il server su 4000. Il proxy fa sì
    // che il browser veda un solo indirizzo: le chiamate a /api partono dalla
    // stessa origine della pagina, quindi niente CORS e niente URL diversi
    // tra sviluppo e produzione, dove il server serve anche il client.
    proxy: {
      '/api': 'http://localhost:4000',
      // ws: true fa passare anche l'handshake di upgrade. Senza, la richiesta
      // verrebbe inoltrata come una normale GET e la connessione in tempo
      // reale non si aprirebbe mai in sviluppo.
      '/ws': { target: 'ws://localhost:4000', ws: true },
    },
  },
});
