-- Data dell'ultimo invio del link per email (scritta dalla funzione send-player-links).
alter table public.player_links add column sent_at timestamptz;
