-- AniVerse — schema do Supabase
-- Como usar: Supabase > SQL Editor > cole tudo > Run.
-- Cria profiles + user_anime com Row Level Security (cada usuário só vê os próprios dados).
-- Nenhuma chave administrativa vai para o frontend: o app usa só a chave anon/public.

create extension if not exists pgcrypto;

-- Perfil público básico do usuário (nome de exibição e avatar por URL)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Lista pessoal: um registro por anime por usuário
create table if not exists public.user_anime (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  media_id integer not null, -- ID do anime na AniList
  title text not null,
  cover text,
  status text check (status in ('watching', 'planning', 'completed', 'paused', 'dropped')),
  favorite boolean not null default false,
  progress integer not null default 0 check (progress >= 0),
  total_episodes integer check (total_episodes is null or total_episodes >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, media_id)
);

create index if not exists user_anime_user_idx on public.user_anime (user_id);
create index if not exists user_anime_user_status_idx on public.user_anime (user_id, status);

-- Row Level Security
alter table public.profiles enable row level security;
alter table public.user_anime enable row level security;

-- profiles: cada um lê/edita só o próprio perfil
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- user_anime: cada um lê/cria/edita/apaga só a própria lista
drop policy if exists "user_anime_select_own" on public.user_anime;
create policy "user_anime_select_own"
  on public.user_anime for select
  using (auth.uid() = user_id);

drop policy if exists "user_anime_insert_own" on public.user_anime;
create policy "user_anime_insert_own"
  on public.user_anime for insert
  with check (auth.uid() = user_id);

drop policy if exists "user_anime_update_own" on public.user_anime;
create policy "user_anime_update_own"
  on public.user_anime for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "user_anime_delete_own" on public.user_anime;
create policy "user_anime_delete_own"
  on public.user_anime for delete
  using (auth.uid() = user_id);

-- Cria o perfil automaticamente quando a conta é criada no Auth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id)
  values (new.id)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
