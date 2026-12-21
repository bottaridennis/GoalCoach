-- GoalCoach: schema iniziale.
-- Ogni riga appartiene a un utente (user_id). RLS attiva su tutte le tabelle:
-- un utente autenticato vede e modifica solo le proprie righe; gli anonimi nulla.
-- Gli id sono testo per restare compatibili con i dati creati offline dall'app.

-- ---------- Funzione comune: aggiorna updated_at ----------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------- Impostazioni globali (una riga per utente) ----------
create table public.settings (
  user_id uuid primary key not null default auth.uid() references auth.users on delete cascade,
  roles text[] not null default '{}',
  fields jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ---------- Squadre ----------
create table public.teams (
  id text primary key default gen_random_uuid()::text,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  category text,
  season text,
  staff text,
  position integer not null default 0,
  updated_at timestamptz not null default now()
);

-- ---------- Test fisici ----------
create table public.tests (
  id text primary key default gen_random_uuid()::text,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  unit text not null,
  category text,
  better text not null default 'higher' check (better in ('higher', 'lower', 'none')),
  decimals smallint not null default 1 check (decimals between 0 and 3),
  trials smallint not null default 1 check (trials between 1 and 6),
  aggregate text not null default 'best' check (aggregate in ('best', 'avg')),
  description text,
  targets jsonb not null default '[]'::jsonb,
  position integer not null default 0,
  updated_at timestamptz not null default now()
);

-- ---------- Voci della valutazione tecnico-tattica ----------
create table public.criteria (
  id text primary key default gen_random_uuid()::text,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  group_name text not null default 'Generale',
  position integer not null default 0,
  updated_at timestamptz not null default now()
);

-- ---------- Giocatori ----------
-- I campi configurabili dalle Impostazioni (predefiniti opzionali e personalizzati) stanno in data.
create table public.players (
  id text primary key default gen_random_uuid()::text,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  team_id text not null references public.teams (id) on delete restrict,
  first_name text not null,
  last_name text not null,
  number text,
  roles text[] not null default '{}',
  photo text,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ---------- Infortuni ----------
create table public.injuries (
  id text primary key default gen_random_uuid()::text,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  player_id text not null references public.players (id) on delete cascade,
  date date not null,
  return_date date,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ---------- Valutazioni dei test ----------
create table public.evaluations (
  id text primary key default gen_random_uuid()::text,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  player_id text not null references public.players (id) on delete cascade,
  test_id text not null references public.tests (id) on delete cascade,
  date date not null,
  value numeric not null,
  trials numeric[],
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ---------- Schede tecnico-tattiche ----------
create table public.ratings (
  id text primary key default gen_random_uuid()::text,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  player_id text not null references public.players (id) on delete cascade,
  date date not null,
  scores jsonb not null default '{}'::jsonb,
  notes text,
  updated_at timestamptz not null default now()
);

-- ---------- Indici (user_id per la RLS, chiavi esterne) ----------
create index teams_user_id_idx on public.teams (user_id);
create index tests_user_id_idx on public.tests (user_id);
create index criteria_user_id_idx on public.criteria (user_id);
create index players_user_id_idx on public.players (user_id);
create index players_team_id_idx on public.players (team_id);
create index injuries_user_id_idx on public.injuries (user_id);
create index injuries_player_id_idx on public.injuries (player_id);
create index evaluations_user_id_idx on public.evaluations (user_id);
create index evaluations_player_id_idx on public.evaluations (player_id);
create index evaluations_test_id_idx on public.evaluations (test_id);
create index ratings_user_id_idx on public.ratings (user_id);
create index ratings_player_id_idx on public.ratings (player_id);

-- ---------- Trigger updated_at, RLS e policy su ogni tabella ----------
do $$
declare
  t text;
begin
  foreach t in array array['settings', 'teams', 'tests', 'criteria', 'players', 'injuries', 'evaluations', 'ratings']
  loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "%1$s_select_own" on public.%1$I for select to authenticated using (user_id = (select auth.uid()))', t);
    execute format('create policy "%1$s_insert_own" on public.%1$I for insert to authenticated with check (user_id = (select auth.uid()))', t);
    execute format('create policy "%1$s_update_own" on public.%1$I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('create policy "%1$s_delete_own" on public.%1$I for delete to authenticated using (user_id = (select auth.uid()))', t);
  end loop;
end;
$$;
