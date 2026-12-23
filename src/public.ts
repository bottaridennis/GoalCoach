/* Modulo pubblico RPE-TQR del giocatore: chiamate senza accesso, solo con il codice del link.
 * Le funzioni del database controllano il codice e mostrano/scrivono solo le sedute recenti di quel giocatore. */
import { supabase } from './supabase';

export type FormSession = { id: string; date: string; kind: string; minutes: number; tqr: number | null; rpe: number | null };
export type FormData = { first_name: string; team: string; sessions: FormSession[] };

async function form(token: string): Promise<FormData | null> {
  const { data, error } = await supabase.rpc('wellness_form', { p_token: token });
  if (error) throw new Error(error.message);
  return (data as FormData | null) ?? null;
}

async function submit(token: string, session: string, tqr: number, rpe: number): Promise<boolean> {
  const { data, error } = await supabase.rpc('wellness_submit', { p_token: token, p_session: session, p_tqr: tqr, p_rpe: rpe });
  if (error) throw new Error(error.message);
  return data === true;
}

window.GC.publicForm = { form, submit };
