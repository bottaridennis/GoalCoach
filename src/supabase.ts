import { createClient } from '@supabase/supabase-js';
import type { Database } from './database.types';

// Solo URL del progetto e chiave publishable/anon, lette dalle variabili d'ambiente di Vite.
// La chiave anon è pubblica per natura: i dati sono protetti dalla Row Level Security.
const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  throw new Error('Configura VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY (vedi .env.example).');
}

export const supabase = createClient<Database>(url, anonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    // PKCE: il magic link torna con ?code=… e non usa l'hash, che l'app usa per la navigazione.
    flowType: 'pkce',
  },
});

// Indirizzo a cui torna il magic link: radice dell'app tenendo conto del base di Vite
// (http://localhost:3000/ in sviluppo, https://bottaridennis.github.io/GoalCoach/ in produzione).
export const redirectUrl = () => `${window.location.origin}${import.meta.env.BASE_URL}`;
