# Monolith

Gestione di squadre, giocatori, infortuni e valutazioni per allenatori. Web app (Vite) pubblicata su GitHub Pages, dati su Supabase con copia offline sul dispositivo.

## Sezioni

- **Società**: nome, logo e colore (Impostazioni > Società); foto per ogni squadra.
- **Squadra**: pagina con foto e quattro sezioni.
  - **Info rosa**: griglia o elenco, ordine per reparto, anamnesi sportiva con domande modificabili.
  - **Gestione infortuni**: resoconto, andamento mensile, allegati (Supabase Storage, bucket privato `attachments`).
  - **Dati giocatori**: valutazioni e report, con esportazione CSV, PDF e stampa.
  - **RPE-TQR**: sedute, carico (RPE × minuti), rapporto acuto/cronico, link personale per ogni giocatore.
- **Link del giocatore** (`#/r/<codice>`): funziona senza account. Passa solo dalle funzioni del database `wellness_form` e `wellness_submit`, che accettano un codice valido e solo le sedute degli ultimi 3 giorni.

## Sviluppo

```bash
npm install
cp .env.example .env   # inserisci URL e chiave publishable del progetto Supabase DI TEST
npm run dev            # http://localhost:3000
```

### Due database

| | Progetto Supabase | Dove si usa |
|---|---|---|
| Test | `monolith-test` | in locale (`.env`), con l'etichetta "DB di test" sullo schermo |
| Produzione | `goalcoach` | solo nel sito pubblicato: URL e chiave stanno nei secrets di GitHub Actions |

In locale l'app si rifiuta di partire se `.env` punta alla produzione. Ogni migrazione in `supabase/migrations/` va applicata a entrambi i progetti, prima al test.

| Comando | Cosa fa |
|---|---|
| `npm run lint` | ESLint |
| `npm run build` | controllo dei tipi e build in `dist/` |
| `npm run check:rls` | verifica che un client non autenticato non legga né scriva nulla |
| `npm run check:mapping` | verifica che i dati passino nel database e tornino identici |

## Dati e sicurezza

- Lo schema è in `supabase/migrations/`; i tipi generati in `src/database.types.ts`.
- Ogni tabella ha `user_id` e la Row Level Security attiva: ogni utente vede e modifica solo le proprie righe.
- Il frontend usa solo URL e chiave publishable (anon), da variabili d'ambiente. Nessuna chiave segreta nel codice o nei workflow.
- Accesso con magic link via email. Senza accesso l'app non legge né mostra dati.
- Le modifiche si salvano subito sul dispositivo e partono verso Supabase appena c'è rete.

## Deploy

`.github/workflows/deploy.yml` pubblica su GitHub Pages a ogni push su `main`, leggendo `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` dai secrets del repository. `keepalive.yml` interroga Supabase ogni 3 giorni per evitare la pausa del piano gratuito.
