/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  // 'class' e non 'media': il tema segue il sistema solo la prima volta, poi
  // vince la scelta di chi usa l'app. Con 'media' l'interruttore non potrebbe
  // esistere.
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // La palette del progetto in un posto solo: cambiarla qui la cambia
        // ovunque, invece di rincorrere i codici esadecimali nei componenti.
        ink: '#0f172a',
        surface: '#f1f5f9',
      },
    },
  },
  plugins: [],
};
