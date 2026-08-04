import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

type Tema = 'light' | 'dark';

const CHIAVE = 'synapse:tema';

/**
 * Chiaro o scuro.
 *
 * La scelta si ricorda in localStorage, ma il valore iniziale lo decide il
 * sistema operativo: chi tiene il Mac in modalità scura non deve trovarsi una
 * pagina bianca in faccia la prima volta che apre l'app.
 *
 * Tailwind attiva le classi `dark:` guardando una classe sull'elemento <html>
 * (darkMode: 'class'): è quella che questo componente accende e spegne.
 */
function temaIniziale(): Tema {
  const salvato = localStorage.getItem(CHIAVE);
  if (salvato === 'light' || salvato === 'dark') return salvato;
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function ThemeToggle() {
  const [tema, setTema] = useState<Tema>(temaIniziale);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', tema === 'dark');
    localStorage.setItem(CHIAVE, tema);
  }, [tema]);

  return (
    <button
      onClick={() => setTema((precedente) => (precedente === 'dark' ? 'light' : 'dark'))}
      aria-label={tema === 'dark' ? 'Passa al tema chiaro' : 'Passa al tema scuro'}
      className="flex items-center text-slate-400 hover:text-slate-800 dark:hover:text-slate-100"
    >
      {tema === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
    </button>
  );
}
