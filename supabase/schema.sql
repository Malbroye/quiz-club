-- Schéma Supabase pour La Bande de Quiz (classement, comptes, rôles, style).
-- À exécuter dans Supabase : SQL Editor → New query → Run.

create table if not exists public.players (
  id text primary key,                 -- identifiant Google (sub)
  name text not null,                  -- pseudo
  avatar text not null default '👾',
  email text,
  picture text,                        -- photo Google (URL)
  photo text,                          -- photo de profil importée (base64)
  role text,                           -- identifiant du rôle (admin, beta, pote, ...)
  banner_data text,                    -- style de bannière perso (JSON : couleur, police, effets)
  created_at bigint not null
);

create table if not exists public.sessions (
  token text primary key,
  player_id text not null references public.players (id) on delete cascade,
  created_at bigint not null
);

create table if not exists public.stats (
  player_id text primary key references public.players (id) on delete cascade,
  games int not null default 0,
  blind_tests int not null default 0,
  correct int not null default 0,
  wrong int not null default 0,
  timeouts int not null default 0,
  response_ms bigint not null default 0,
  timed_correct int not null default 0,
  best_streak int not null default 0,
  best_score int not null default 0,
  total_points bigint not null default 0,
  last_seen bigint not null default 0
);

create table if not exists public.settings (
  key text primary key,
  value text not null
);

-- Enregistre (ou met à jour) les stats d'une partie de façon atomique.
create or replace function public.record_stats(
  p_player_id text,
  p_blind int,
  p_correct int,
  p_wrong int,
  p_timeouts int,
  p_response_ms bigint,
  p_timed_correct int,
  p_best_streak int,
  p_best_score int,
  p_total_points int
) returns void language plpgsql as $$
begin
  insert into public.stats (
    player_id, games, blind_tests, correct, wrong, timeouts, response_ms,
    timed_correct, best_streak, best_score, total_points, last_seen
  ) values (
    p_player_id, 1, p_blind, p_correct, p_wrong, p_timeouts, p_response_ms,
    p_timed_correct, p_best_streak, p_best_score, p_total_points,
    (extract(epoch from now()) * 1000)::bigint
  )
  on conflict (player_id) do update set
    games = stats.games + 1,
    blind_tests = stats.blind_tests + excluded.blind_tests,
    correct = stats.correct + excluded.correct,
    wrong = stats.wrong + excluded.wrong,
    timeouts = stats.timeouts + excluded.timeouts,
    response_ms = stats.response_ms + excluded.response_ms,
    timed_correct = stats.timed_correct + excluded.timed_correct,
    best_streak = greatest(stats.best_streak, excluded.best_streak),
    best_score = greatest(stats.best_score, excluded.best_score),
    total_points = stats.total_points + excluded.total_points,
    last_seen = excluded.last_seen;
end $$;
