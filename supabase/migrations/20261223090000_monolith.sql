-- Monolith: società, foto squadra, anamnesi, sedute RPE-TQR, link per i giocatori, allegati infortuni.

-- ---------- Società e anamnesi (impostazioni globali) ----------
alter table public.settings
  add column club jsonb not null default '{}'::jsonb,       -- { name, color, logo }
  add column anamnesis jsonb not null default '[]'::jsonb;  -- domande dell'anamnesi sportiva

-- ---------- Foto della squadra ----------
alter table public.teams add column photo text;

-- ---------- Sedute (allenamenti, partite) ----------
create table public.sessions (
  id text primary key default gen_random_uuid()::text,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  team_id text not null references public.teams (id) on delete cascade,
  date date not null,
  kind text not null default 'Allenamento',
  minutes smallint not null default 90 check (minutes between 0 and 600),
  notes text,
  updated_at timestamptz not null default now()
);

-- ---------- RPE (Borg 0-10) e TQR (6-20) per giocatore e seduta ----------
-- id = '<session_id>:<player_id>', così allenatore e giocatore scrivono sempre la stessa riga.
create table public.wellness (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  session_id text not null references public.sessions (id) on delete cascade,
  player_id text not null references public.players (id) on delete cascade,
  tqr smallint check (tqr between 6 and 20),
  rpe smallint check (rpe between 0 and 10),
  minutes smallint check (minutes between 0 and 600),
  source text not null default 'coach' check (source in ('coach', 'player')),
  updated_at timestamptz not null default now(),
  unique (session_id, player_id),
  check (id = session_id || ':' || player_id)
);

-- ---------- Link personali per la compilazione da parte dei giocatori ----------
-- id = player_id. Il token (256 bit casuali) è leggibile solo dal proprietario grazie alla RLS:
-- così l'allenatore può reinviare il link quando serve.
create table public.player_links (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  player_id text not null unique references public.players (id) on delete cascade,
  token text not null unique check (length(token) >= 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (id = player_id)
);

create index sessions_user_id_idx on public.sessions (user_id);
create index sessions_team_id_idx on public.sessions (team_id, date);
create index wellness_user_id_idx on public.wellness (user_id);
create index wellness_player_id_idx on public.wellness (player_id);
create index player_links_user_id_idx on public.player_links (user_id);

do $$
declare
  t text;
begin
  foreach t in array array['sessions', 'wellness', 'player_links']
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

-- ---------- Modulo pubblico del giocatore ----------
-- Il giocatore non ha un account: il link contiene un token. Queste due funzioni sono l'unico
-- accesso possibile senza login e girano con i permessi del proprietario (security definer),
-- ma espongono solo: nome del giocatore, nome della squadra e le sedute degli ultimi 3 giorni
-- della sua squadra; e scrivono solo RPE/TQR di quel giocatore per quelle sedute.

create or replace function public.wellness_form(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_player public.players;
  v_today date := (now() at time zone 'Europe/Rome')::date;
begin
  if p_token is null or length(p_token) < 40 then
    return null;
  end if;
  select p.* into v_player
  from public.player_links l
  join public.players p on p.id = l.player_id
  where l.token = p_token;
  if not found then
    return null;
  end if;
  return jsonb_build_object(
    'first_name', v_player.first_name,
    'team', (select t.name from public.teams t where t.id = v_player.team_id),
    'sessions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'date', s.date, 'kind', s.kind, 'minutes', s.minutes,
        'tqr', w.tqr, 'rpe', w.rpe) order by s.date desc, s.id)
      from public.sessions s
      left join public.wellness w on w.session_id = s.id and w.player_id = v_player.id
      where s.team_id = v_player.team_id
        and s.user_id = v_player.user_id
        and s.date between v_today - 2 and v_today
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.wellness_submit(p_token text, p_session text, p_tqr integer, p_rpe integer)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_player public.players;
  v_today date := (now() at time zone 'Europe/Rome')::date;
begin
  if p_token is null or length(p_token) < 40 or p_session is null then
    return false;
  end if;
  if (p_tqr is null and p_rpe is null)
     or (p_tqr is not null and p_tqr not between 6 and 20)
     or (p_rpe is not null and p_rpe not between 0 and 10) then
    return false;
  end if;
  select p.* into v_player
  from public.player_links l
  join public.players p on p.id = l.player_id
  where l.token = p_token;
  if not found then
    return false;
  end if;
  perform 1 from public.sessions s
  where s.id = p_session
    and s.team_id = v_player.team_id
    and s.user_id = v_player.user_id
    and s.date between v_today - 2 and v_today;
  if not found then
    return false;
  end if;
  insert into public.wellness (id, user_id, session_id, player_id, tqr, rpe, source)
  values (p_session || ':' || v_player.id, v_player.user_id, p_session, v_player.id, p_tqr, p_rpe, 'player')
  on conflict (id) do update
    set tqr = coalesce(excluded.tqr, public.wellness.tqr),
        rpe = coalesce(excluded.rpe, public.wellness.rpe),
        source = 'player';
  return true;
end;
$$;

revoke all on function public.wellness_form(text) from public;
revoke all on function public.wellness_submit(text, text, integer, integer) from public;
grant execute on function public.wellness_form(text) to anon, authenticated;
grant execute on function public.wellness_submit(text, text, integer, integer) to anon, authenticated;

-- ---------- Allegati degli infortuni (Storage privato) ----------
-- Percorso dei file: <user_id>/<injury_id>/<nome file>. Ogni utente vede solo la propria cartella.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('attachments', 'attachments', false, 10485760,
        array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do nothing;

create policy "attachments_select_own" on storage.objects for select to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "attachments_insert_own" on storage.objects for insert to authenticated
  with check (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "attachments_update_own" on storage.objects for update to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "attachments_delete_own" on storage.objects for delete to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
