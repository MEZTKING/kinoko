-- Kinoko schema: profiles, tracking (library, diary, lists) and social (follows, review likes, comments).
-- Every table has row-level security. Reads follow profile privacy; writes are owner-only.

create extension if not exists pgcrypto;

-- ───────────────────────── helpers ─────────────────────────

-- A media snapshot as stored by the app: { kind, id, title, year?, poster?, format?, runtime?, episodes?, genres?, score? }.
-- Posters may only point at the two catalogue CDNs, so profiles can't be used to hotlink arbitrary images.
create or replace function public.valid_media(m jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(m) = 'object'
    and m->>'kind' in ('movie', 'tv', 'anime')
    and coalesce(m->>'id', '') ~ '^[0-9]{1,12}$'
    and length(coalesce(m->>'title', '')) between 1 and 300
    and (m->'poster' is null or jsonb_typeof(m->'poster') = 'null'
         or m->>'poster' like 'https://s4.anilist.co/%'
         or m->>'poster' like 'https://image.tmdb.org/%')
    and (m->'genres' is null or jsonb_typeof(m->'genres') in ('array', 'null'))
    and pg_column_size(m) < 4096
$$;

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ───────────────────────── profiles ─────────────────────────

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null default '' check (length(display_name) <= 50),
  bio text not null default '' check (length(bio) <= 300),
  is_private boolean not null default false,
  created_at timestamptz not null default now()
);



-- Create a profile for every new auth user. Username comes from sign-up metadata when valid and free.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  wanted text := lower(coalesce(new.raw_user_meta_data->>'username', ''));
  final text;
begin
  if wanted ~ '^[a-z0-9_]{3,20}$' and not exists (select 1 from public.profiles where username = wanted) then
    final := wanted;
  else
    loop
      final := 'user_' || substr(md5(random()::text || new.id::text), 1, 10);
      exit when not exists (select 1 from public.profiles where username = final);
    end loop;
  end if;
  insert into public.profiles (id, username, display_name)
  values (new.id, final, left(coalesce(new.raw_user_meta_data->>'display_name', wanted, ''), 50));
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Is `owner`'s activity visible to the current user? Private profiles are visible to their owner only.
create or replace function public.can_view(owner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select owner = auth.uid()
    or exists (select 1 from public.profiles p where p.id = owner and not p.is_private)
$$;

-- ───────────────────────── tracking ─────────────────────────

create table public.library_entries (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  media jsonb not null check (public.valid_media(media)),
  media_key text generated always as ((media->>'kind') || ':' || (media->>'id')) stored,
  status text not null check (status in ('watching', 'completed', 'planning', 'paused', 'dropped')),
  progress integer not null default 0 check (progress between 0 and 100000),
  rating smallint check (rating between 1 and 10),
  liked boolean not null default false,
  favorite boolean not null default false,
  rewatches integer not null default 0 check (rewatches between 0 and 10000),
  added_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  primary key (user_id, media_key)
);
create index library_entries_updated on public.library_entries (user_id, updated_at desc);

-- At most four favourites ("top four") per person.
create or replace function public.check_favorites() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.favorite and (
    select count(*) from public.library_entries
    where user_id = new.user_id and favorite
      and media_key <> (new.media->>'kind') || ':' || (new.media->>'id')  -- generated columns aren't set yet in BEFORE triggers
  ) >= 4 then
    raise exception 'A top four can hold four titles' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger library_favorites before insert or update of favorite on public.library_entries
  for each row execute function public.check_favorites();
create trigger library_touch before update on public.library_entries
  for each row execute function public.touch_updated_at();

create table public.diary_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  media jsonb not null check (public.valid_media(media)),
  media_key text generated always as ((media->>'kind') || ':' || (media->>'id')) stored,
  watched_on date not null check (watched_on between date '1900-01-01' and current_date + 1),
  rating smallint check (rating between 1 and 10),
  liked boolean not null default false,
  rewatch boolean not null default false,
  review text not null default '' check (length(review) <= 20000),
  spoiler boolean not null default false,
  episode integer check (episode between 1 and 100000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index diary_entries_user on public.diary_entries (user_id, watched_on desc, created_at desc);
create index diary_entries_recent on public.diary_entries (created_at desc);
create index diary_entries_media on public.diary_entries (media_key, created_at desc);
create trigger diary_touch before update on public.diary_entries
  for each row execute function public.touch_updated_at();

create table public.lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (length(name) between 1 and 100),
  description text not null default '' check (length(description) <= 1000),
  ranked boolean not null default false,
  is_public boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index lists_user on public.lists (user_id, updated_at desc);
create trigger lists_touch before update on public.lists
  for each row execute function public.touch_updated_at();

create table public.list_items (
  list_id uuid not null references public.lists (id) on delete cascade,
  media jsonb not null check (public.valid_media(media)),
  media_key text generated always as ((media->>'kind') || ':' || (media->>'id')) stored,
  position integer not null default 0 check (position between 0 and 100000),
  added_at timestamptz not null default now(),
  primary key (list_id, media_key)
);

-- Lists are capped so a single list can't grow without bound.
create or replace function public.check_list_size() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select count(*) from public.list_items where list_id = new.list_id) >= 1000 then
    raise exception 'A list can hold 1000 titles' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger list_items_cap before insert on public.list_items
  for each row execute function public.check_list_size();

-- ───────────────────────── social ─────────────────────────

create table public.follows (
  follower_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  followee_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index follows_followee on public.follows (followee_id);

create table public.review_likes (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  diary_id uuid not null references public.diary_entries (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, diary_id)
);
create index review_likes_diary on public.review_likes (diary_id);

create table public.review_comments (
  id uuid primary key default gen_random_uuid(),
  diary_id uuid not null references public.diary_entries (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index review_comments_diary on public.review_comments (diary_id, created_at);

-- ───────────────────────── row-level security ─────────────────────────

alter table public.profiles enable row level security;
alter table public.library_entries enable row level security;
alter table public.diary_entries enable row level security;
alter table public.lists enable row level security;
alter table public.list_items enable row level security;
alter table public.follows enable row level security;
alter table public.review_likes enable row level security;
alter table public.review_comments enable row level security;

-- Profiles: anyone can see who exists (needed to find and follow people); only you edit yours.
create policy "profiles are public" on public.profiles for select using (true);
create policy "edit own profile" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Owner-only writes, privacy-aware reads.
create policy "read visible library" on public.library_entries for select using (public.can_view(user_id));
create policy "insert own library" on public.library_entries for insert to authenticated with check (user_id = auth.uid());
create policy "update own library" on public.library_entries for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "delete own library" on public.library_entries for delete to authenticated using (user_id = auth.uid());

create policy "read visible diary" on public.diary_entries for select using (public.can_view(user_id));
create policy "insert own diary" on public.diary_entries for insert to authenticated with check (user_id = auth.uid());
create policy "update own diary" on public.diary_entries for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "delete own diary" on public.diary_entries for delete to authenticated using (user_id = auth.uid());

create policy "read visible lists" on public.lists for select
  using (user_id = auth.uid() or (is_public and public.can_view(user_id)));
create policy "insert own lists" on public.lists for insert to authenticated with check (user_id = auth.uid());
create policy "update own lists" on public.lists for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "delete own lists" on public.lists for delete to authenticated using (user_id = auth.uid());

create policy "read items of visible lists" on public.list_items for select
  using (exists (select 1 from public.lists l where l.id = list_id));  -- lists RLS applies inside
create policy "write items of own lists" on public.list_items for all to authenticated
  using (exists (select 1 from public.lists l where l.id = list_id and l.user_id = auth.uid()))
  with check (exists (select 1 from public.lists l where l.id = list_id and l.user_id = auth.uid()));

create policy "follows are public" on public.follows for select using (true);
create policy "follow as yourself" on public.follows for insert to authenticated with check (follower_id = auth.uid());
create policy "unfollow as yourself" on public.follows for delete to authenticated using (follower_id = auth.uid());

create policy "read likes on visible reviews" on public.review_likes for select
  using (exists (select 1 from public.diary_entries d where d.id = diary_id));
create policy "like visible reviews" on public.review_likes for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.diary_entries d where d.id = diary_id));
create policy "unlike" on public.review_likes for delete to authenticated using (user_id = auth.uid());

create policy "read comments on visible reviews" on public.review_comments for select
  using (exists (select 1 from public.diary_entries d where d.id = diary_id));
create policy "comment on visible reviews" on public.review_comments for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.diary_entries d where d.id = diary_id));
-- You can delete your own comments, and any comment on your own review.
create policy "delete own or on own review" on public.review_comments for delete to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.diary_entries d where d.id = diary_id and d.user_id = auth.uid()));

-- ───────────────────────── privileges ─────────────────────────

revoke all on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to anon, authenticated;
grant insert, update, delete on public.library_entries, public.diary_entries, public.lists, public.list_items,
  public.follows, public.review_likes, public.review_comments to authenticated;
-- Profiles: only these columns are editable (id and created_at are fixed).
grant update (username, display_name, bio, is_private) on public.profiles to authenticated;
-- Comments are immutable once posted (delete and re-post to change).
revoke update on public.review_comments from authenticated;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
