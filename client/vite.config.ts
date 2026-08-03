import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // In sviluppo il client gira su 5173 e il server su 4000. Il proxy fa sì
    // che il browser veda un solo indirizzo: le chiamate a /api partono dalla
    // stessa origine della pagina, quindi niente CORS e niente URL diversi
    // tra sviluppo e produzione, dove il server serve anche il client.
    proxy: {
      '/api': 'http://localhost:4000',
    },
  },
});
