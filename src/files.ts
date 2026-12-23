/* Allegati (referti, esami) degli infortuni, su Supabase Storage.
 * Bucket privato "attachments": ogni file sta in <user_id>/<injury_id>/<nome>, e la RLS permette
 * a ogni utente di leggere e scrivere solo la propria cartella. I file si aprono con un link
 * temporaneo (firmato) che scade dopo pochi minuti. */
import { supabase } from './supabase';

export type Attachment = { path: string; name: string; size: number; type: string };

const BUCKET = 'attachments';
const MAX = 10 * 1024 * 1024;
const TYPES = /^(application\/pdf|image\/(jpeg|png|webp|heic|heif))$/;

async function userId() {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error('Accesso scaduto: entra di nuovo.');
  return id;
}

// Nome file sicuro per il percorso: niente barre o caratteri strani, lunghezza limitata.
const safeName = (n: string) => n.normalize('NFKD').replace(/[^\w.-]+/g, '_').replace(/_+/g, '_').slice(-80) || 'file';

export async function upload(injuryId: string, file: File): Promise<Attachment> {
  if (!navigator.onLine) throw new Error('Serve la connessione per caricare un allegato.');
  if (file.size > MAX) throw new Error('Il file supera 10 MB.');
  if (!TYPES.test(file.type)) throw new Error('Formato non supportato: carica un PDF o una foto (JPG, PNG).');
  const path = `${await userId()}/${injuryId}/${Date.now().toString(36)}-${safeName(file.name)}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error(`Caricamento non riuscito: ${error.message}`);
  return { path, name: file.name, size: file.size, type: file.type };
}

export async function open(path: string) {
  if (!navigator.onLine) throw new Error('Serve la connessione per aprire un allegato.');
  // La finestra si apre subito (al tocco) e poi riceve l'indirizzo: così i browser non la bloccano.
  const win = window.open('', '_blank');
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 300);
  if (error || !data) { win?.close(); throw new Error('Allegato non disponibile.'); }
  if (win) win.location.href = data.signedUrl; else window.location.href = data.signedUrl;
}

export async function remove(paths: string[]) {
  if (!paths.length) return;
  const { error } = await supabase.storage.from(BUCKET).remove(paths);
  if (error) throw new Error(`Eliminazione non riuscita: ${error.message}`);
}

window.GC.files = { upload, open, remove };
