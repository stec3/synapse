/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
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
