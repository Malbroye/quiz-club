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
  quiz_games int not null default 0,        -- parties de quiz classique / illustré / adulte
  rent_games int not null default 0,        -- parties de Devine le Loyer
  personality_games int not null default 0, -- questionnaires de personnalité
  arcade_games int not null default 0,      -- parties d'arcade
  wins int not null default 0,              -- parties gagnées (toutes catégories)
  quiz_wins int not null default 0,
  blind_wins int not null default 0,
  rent_wins int not null default 0,
  personality_wins int not null default 0,
  arcade_wins int not null default 0,
  quiz_theme_stats jsonb not null default '{}'::jsonb,
  blind_genre_stats jsonb not null default '{}'::jsonb,
  correct int not null default 0,
  wrong int not null default 0,
  timeouts int not null default 0,
  response_ms bigint not null default 0,
  timed_correct int not null default 0,
  best_streak int not null default 0,
  best_score int not null default 0,
  total_points bigint not null default 0,
  quiz_points bigint not null default 0,
  blind_points bigint not null default 0,
  rent_points bigint not null default 0,
  personality_points bigint not null default 0,
  arcade_points bigint not null default 0,
  last_seen bigint not null default 0
);

-- Migration pour les bases créées avant les compteurs par mode.
alter table public.stats add column if not exists quiz_games int not null default 0;
alter table public.stats add column if not exists rent_games int not null default 0;
alter table public.stats add column if not exists personality_games int not null default 0;
alter table public.stats add column if not exists arcade_games int not null default 0;
alter table public.stats add column if not exists wins int not null default 0;
alter table public.stats add column if not exists quiz_wins int not null default 0;
alter table public.stats add column if not exists blind_wins int not null default 0;
alter table public.stats add column if not exists rent_wins int not null default 0;
alter table public.stats add column if not exists personality_wins int not null default 0;
alter table public.stats add column if not exists arcade_wins int not null default 0;
alter table public.stats add column if not exists quiz_theme_stats jsonb not null default '{}'::jsonb;
alter table public.stats add column if not exists blind_genre_stats jsonb not null default '{}'::jsonb;
alter table public.stats add column if not exists quiz_points bigint not null default 0;
alter table public.stats add column if not exists blind_points bigint not null default 0;
alter table public.stats add column if not exists rent_points bigint not null default 0;
alter table public.stats add column if not exists personality_points bigint not null default 0;
alter table public.stats add column if not exists arcade_points bigint not null default 0;
alter table public.stats add column if not exists bac_games int not null default 0;
alter table public.stats add column if not exists bac_wins int not null default 0;
alter table public.stats add column if not exists bac_points bigint not null default 0;
alter table public.stats add column if not exists intrus_games int not null default 0;
alter table public.stats add column if not exists intrus_wins int not null default 0;
alter table public.stats add column if not exists intrus_points bigint not null default 0;
alter table public.stats add column if not exists pixel_games int not null default 0;
alter table public.stats add column if not exists pixel_wins int not null default 0;
alter table public.stats add column if not exists pixel_points bigint not null default 0;
alter table public.stats add column if not exists price_games int not null default 0;
alter table public.stats add column if not exists price_wins int not null default 0;
alter table public.stats add column if not exists price_points bigint not null default 0;
update public.stats
set quiz_games = greatest(games - blind_tests - rent_games - personality_games - arcade_games, 0)
where quiz_games = 0;
-- Anciennes stats : les points non détaillés sont attribués au quiz.
update public.stats
set quiz_points = total_points
where quiz_points = 0
  and blind_points = 0
  and rent_points = 0
  and personality_points = 0
  and arcade_points = 0;

create table if not exists public.settings (
  key text primary key,
  value text not null
);

-- Enregistre (ou met à jour) les stats d'une partie de façon atomique.
-- On supprime les anciennes signatures pour que les appels avec seulement les
-- paramètres historiques utilisent les nouveaux paramètres par défaut.
drop function if exists public.record_stats(text, int, int, int, int, bigint, int, int, int, int);
drop function if exists public.record_stats(text, int, int, int, int, bigint, int, int, int, int, int, int, int, int);
drop function if exists public.record_stats(text, int, int, int, int, bigint, int, int, int, int, int, int, int, int, int, int, int, int, int);
drop function if exists public.record_stats(text, int, int, int, int, bigint, int, int, int, int, int, int, int, int, int, int, int, int, int, int);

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
  p_total_points int,
  p_win int default 0,
  p_quiz int default 0,
  p_rent int default 0,
  p_personality int default 0,
  p_arcade int default 0,
  p_quiz_points int default 0,
  p_blind_points int default 0,
  p_rent_points int default 0,
  p_personality_points int default 0,
  p_arcade_points int default 0,
  p_quiz_theme_stats jsonb default '{}'::jsonb,
  p_blind_genre_stats jsonb default '{}'::jsonb
) returns void language plpgsql as $$
begin
  insert into public.stats (
    player_id, games, blind_tests, quiz_games, rent_games, personality_games, arcade_games,
    wins, quiz_wins, blind_wins, rent_wins, personality_wins, arcade_wins,
    quiz_theme_stats, blind_genre_stats,
    correct, wrong, timeouts, response_ms, timed_correct, best_streak, best_score, total_points,
    quiz_points, blind_points, rent_points, personality_points, arcade_points, last_seen
  ) values (
    p_player_id, 1, p_blind, p_quiz, p_rent, p_personality, p_arcade,
    case when p_win = 1 then 1 else 0 end,
    case when p_win = 1 and p_quiz = 1 then 1 else 0 end,
    case when p_win = 1 and p_blind = 1 then 1 else 0 end,
    case when p_win = 1 and p_rent = 1 then 1 else 0 end,
    case when p_win = 1 and p_personality = 1 then 1 else 0 end,
    case when p_win = 1 and p_arcade = 1 then 1 else 0 end,
    p_quiz_theme_stats, p_blind_genre_stats,
    p_correct, p_wrong, p_timeouts, p_response_ms, p_timed_correct, p_best_streak, p_best_score, p_total_points,
    p_quiz_points, p_blind_points, p_rent_points, p_personality_points, p_arcade_points,
    (extract(epoch from now()) * 1000)::bigint
  )
  on conflict (player_id) do update set
    games = stats.games + 1,
    blind_tests = stats.blind_tests + excluded.blind_tests,
    quiz_games = stats.quiz_games + excluded.quiz_games,
    rent_games = stats.rent_games + excluded.rent_games,
    personality_games = stats.personality_games + excluded.personality_games,
    arcade_games = stats.arcade_games + excluded.arcade_games,
    wins = stats.wins + excluded.wins,
    quiz_wins = stats.quiz_wins + excluded.quiz_wins,
    blind_wins = stats.blind_wins + excluded.blind_wins,
    rent_wins = stats.rent_wins + excluded.rent_wins,
    personality_wins = stats.personality_wins + excluded.personality_wins,
    arcade_wins = stats.arcade_wins + excluded.arcade_wins,
    quiz_theme_stats = excluded.quiz_theme_stats,
    blind_genre_stats = excluded.blind_genre_stats,
    correct = stats.correct + excluded.correct,
    wrong = stats.wrong + excluded.wrong,
    timeouts = stats.timeouts + excluded.timeouts,
    response_ms = stats.response_ms + excluded.response_ms,
    timed_correct = stats.timed_correct + excluded.timed_correct,
    best_streak = greatest(stats.best_streak, excluded.best_streak),
    best_score = greatest(stats.best_score, excluded.best_score),
    total_points = stats.total_points + excluded.total_points,
    quiz_points = stats.quiz_points + excluded.quiz_points,
    blind_points = stats.blind_points + excluded.blind_points,
    rent_points = stats.rent_points + excluded.rent_points,
    personality_points = stats.personality_points + excluded.personality_points,
    arcade_points = stats.arcade_points + excluded.arcade_points,
    last_seen = excluded.last_seen;
end $$;

-- Table séparée pour les statistiques Solo (ne se mélange pas au classement Multijoueur).
create table if not exists public.stats_solo (
  player_id text primary key references public.players (id) on delete cascade,
  games int not null default 0,
  blind_tests int not null default 0,
  quiz_games int not null default 0,
  rent_games int not null default 0,
  personality_games int not null default 0,
  arcade_games int not null default 0,
  wins int not null default 0,
  quiz_wins int not null default 0,
  blind_wins int not null default 0,
  rent_wins int not null default 0,
  personality_wins int not null default 0,
  arcade_wins int not null default 0,
  quiz_theme_stats jsonb not null default '{}'::jsonb,
  blind_genre_stats jsonb not null default '{}'::jsonb,
  correct int not null default 0,
  wrong int not null default 0,
  timeouts int not null default 0,
  response_ms bigint not null default 0,
  timed_correct int not null default 0,
  best_streak int not null default 0,
  best_score int not null default 0,
  total_points bigint not null default 0,
  quiz_points bigint not null default 0,
  blind_points bigint not null default 0,
  rent_points bigint not null default 0,
  personality_points bigint not null default 0,
  arcade_points bigint not null default 0,
  last_seen bigint not null default 0
);

create or replace function public.record_solo_stats(
  p_player_id text,
  p_blind int,
  p_correct int,
  p_wrong int,
  p_timeouts int,
  p_response_ms bigint,
  p_timed_correct int,
  p_best_streak int,
  p_best_score int,
  p_total_points int,
  p_win int default 0,
  p_quiz int default 0,
  p_rent int default 0,
  p_personality int default 0,
  p_arcade int default 0,
  p_quiz_points int default 0,
  p_blind_points int default 0,
  p_rent_points int default 0,
  p_personality_points int default 0,
  p_arcade_points int default 0,
  p_quiz_theme_stats jsonb default '{}'::jsonb,
  p_blind_genre_stats jsonb default '{}'::jsonb
) returns void language plpgsql as $$
begin
  insert into public.stats_solo (
    player_id, games, blind_tests, quiz_games, rent_games, personality_games, arcade_games,
    wins, quiz_wins, blind_wins, rent_wins, personality_wins, arcade_wins,
    quiz_theme_stats, blind_genre_stats,
    correct, wrong, timeouts, response_ms, timed_correct, best_streak, best_score, total_points,
    quiz_points, blind_points, rent_points, personality_points, arcade_points, last_seen
  ) values (
    p_player_id, 1, p_blind, p_quiz, p_rent, p_personality, p_arcade,
    case when p_win = 1 then 1 else 0 end,
    case when p_win = 1 and p_quiz = 1 then 1 else 0 end,
    case when p_win = 1 and p_blind = 1 then 1 else 0 end,
    case when p_win = 1 and p_rent = 1 then 1 else 0 end,
    case when p_win = 1 and p_personality = 1 then 1 else 0 end,
    case when p_win = 1 and p_arcade = 1 then 1 else 0 end,
    p_quiz_theme_stats, p_blind_genre_stats,
    p_correct, p_wrong, p_timeouts, p_response_ms, p_timed_correct, p_best_streak, p_best_score, p_total_points,
    p_quiz_points, p_blind_points, p_rent_points, p_personality_points, p_arcade_points,
    (extract(epoch from now()) * 1000)::bigint
  )
  on conflict (player_id) do update set
    games = stats_solo.games + 1,
    blind_tests = stats_solo.blind_tests + excluded.blind_tests,
    quiz_games = stats_solo.quiz_games + excluded.quiz_games,
    rent_games = stats_solo.rent_games + excluded.rent_games,
    personality_games = stats_solo.personality_games + excluded.personality_games,
    arcade_games = stats_solo.arcade_games + excluded.arcade_games,
    wins = stats_solo.wins + excluded.wins,
    quiz_wins = stats_solo.quiz_wins + excluded.quiz_wins,
    blind_wins = stats_solo.blind_wins + excluded.blind_wins,
    rent_wins = stats_solo.rent_wins + excluded.rent_wins,
    personality_wins = stats_solo.personality_wins + excluded.personality_wins,
    arcade_wins = stats_solo.arcade_wins + excluded.arcade_wins,
    quiz_theme_stats = excluded.quiz_theme_stats,
    blind_genre_stats = excluded.blind_genre_stats,
    correct = stats_solo.correct + excluded.correct,
    wrong = stats_solo.wrong + excluded.wrong,
    timeouts = stats_solo.timeouts + excluded.timeouts,
    response_ms = stats_solo.response_ms + excluded.response_ms,
    timed_correct = stats_solo.timed_correct + excluded.timed_correct,
    best_streak = greatest(stats_solo.best_streak, excluded.best_streak),
    best_score = greatest(stats_solo.best_score, excluded.best_score),
    total_points = stats_solo.total_points + excluded.total_points,
    quiz_points = stats_solo.quiz_points + excluded.quiz_points,
    blind_points = stats_solo.blind_points + excluded.blind_points,
    rent_points = stats_solo.rent_points + excluded.rent_points,
    personality_points = stats_solo.personality_points + excluded.personality_points,
    arcade_points = stats_solo.arcade_points + excluded.arcade_points,
    last_seen = excluded.last_seen;
end $$;

-- Colonnes optionnelles pour le mode « Où suis-je ? » (GeoGuessr).
alter table public.stats add column if not exists geo_games int not null default 0;
alter table public.stats add column if not exists geo_wins int not null default 0;
alter table public.stats add column if not exists geo_points bigint not null default 0;
alter table public.stats_solo add column if not exists geo_games int not null default 0;
alter table public.stats_solo add column if not exists geo_wins int not null default 0;
alter table public.stats_solo add column if not exists geo_points bigint not null default 0;
