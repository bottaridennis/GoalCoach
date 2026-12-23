/* Invio dei link personali RPE-TQR per email, tramite la funzione send-player-links di Supabase.
 * Il server legge email e link dal database (con la RLS dell'utente) e invia con Resend:
 * qui si sceglie solo a quali giocatori mandarlo. */
import { supabase } from './supabase';

export type SendResult = {
  sent: string[];
  skipped: { id: string; reason: 'no-email' | 'bad-email' | 'no-link' | 'not-found' }[];
  failed: { id: string; error: string }[];
};

async function sendLinks(playerIds: string[]): Promise<SendResult> {
  if (!navigator.onLine) throw new Error('Serve la connessione per inviare le email.');
  const { data, error } = await supabase.functions.invoke('send-player-links', {
    // In locale i link puntano all'app in locale (database di test); il server accetta solo localhost.
    body: { playerIds, appUrl: `${location.origin}${location.pathname}` },
  });
  if (error) {
    // Messaggio leggibile restituito dalla funzione (es. invio non configurato).
    const body = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error(body?.error || error.message);
  }
  return data as SendResult;
}

window.GC.mail = { sendLinks };
