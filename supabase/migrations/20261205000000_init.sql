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
    and jsonb_typeof(m->'id') = 'string'
    and jsonb_typeof(m->'title') = 'string'
    and length(m->>'title') between 1 and 300
    -- Only known keys, each with the type the app renders, so a crafted row can't break other people's pages.
    and not exists (select 1 from jsonb_object_keys(m) k
                    where k not in ('kind', 'id', 'title', 'year', 'poster', 'format', 'runtime', 'episodes', 'genres', 'score'))
    and coalesce(jsonb_typeof(m->'year'), 'null') in ('number', 'null')
    and coalesce(jsonb_typeof(m->'runtime'), 'null') in ('number', 'null')
    and coalesce(jsonb_typeof(m->'episodes'), 'null') in ('number', 'null')
    and coalesce(jsonb_typeof(m->'score'), 'null') in ('number', 'null')
    and coalesce(jsonb_typeof(m->'format'), 'null') in ('string', 'null')
    and (coalesce(jsonb_typeof(m->'poster'), 'null') = 'null'
         or (jsonb_typeof(m->'poster') = 'string'
             and (m->>'poster' like 'https://s4.anilist.co/%' or m->>'poster' like 'https://image.tmdb.org/%')))
    and (coalesce(jsonb_typeof(m->'genres'), 'null') = 'null'
         or (jsonb_typeof(m->'genres') = 'array'
             and not exists (select 1 from jsonb_array_elements(m->'genres') g where jsonb_typeof(g) <> 'string')))
    and pg_column_size(m) < 4096
$$;

-- Timestamps come from the client (so imported and offline entries keep their real dates) but are clamped:
-- never in the future, and fixed after the first insert. Comments always get the server's clock.
create or replace function public.clamp_times() returns trigger
language plpgsql set search_path = '' as $$
declare
  j jsonb := to_jsonb(new);
begin
  if tg_op = 'UPDATE' then
    if j ? 'created_at' then new.created_at := old.created_at; end if;
    if j ? 'added_at' then new.added_at := old.added_at; end if;
  else
    if j ? 'created_at' then new.created_at := least(coalesce(new.created_at, now()), now()); end if;
    if j ? 'added_at' then new.added_at := least(coalesce(new.added_at, now()), now()); end if;
  end if;
  if j ? 'updated_at' then new.updated_at := least(coalesce(new.updated_at, now()), now()); end if;
  return new;
end $$;

-- Per-person row caps, checked once per statement so bulk imports stay fast.
create or replace function public.check_quota() returns trigger
language plpgsql set search_path = '' as $$
declare
  cap integer := tg_argv[0]::integer;
  over uuid;
begin
  execute format(
    'select t.user_id from public.%I t where t.user_id in (select distinct user_id from new_rows) group by t.user_id having count(*) > %s limit 1',
    tg_table_name, cap) into over;
  if over is not null then
    raise exception 'Limit reached: % rows in %', cap, tg_table_name using errcode = 'check_violation';
  end if;
  return null;
end $$;

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ───────────────────────── profiles ─────────────────────────

-- Names that would let someone pose as the site or its staff.
create or replace function public.reserved_username(u text) returns boolean
language sql immutable set search_path = '' as $$
  select u ~ '^(kinoko|admin|administrator|staff|support|help|moderator|mod|official|system|root|api|auth|settings|signin|signup|null|undefined)(_|$)'
$$;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$' and not public.reserved_username(username)),
  display_name text not null default '' check (length(display_name) <= 50 and display_name !~ '[\u0001-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]'),
  bio text not null default '' check (length(bio) <= 300 and bio !~ '[\u0001-\u0009\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]'),
  is_private boolean not null default false,
  created_at timestamptz not null default now()
);



-- Create a profile for every new auth user. Username comes from sign-up metadata when valid and free.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  wanted text := lower(coalesce(new.raw_user_meta_data->>'username', ''));
  shown text := left(regexp_replace(coalesce(new.raw_user_meta_data->>'display_name', wanted, ''),
                                    '[\u0001-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]', '', 'g'), 50);
begin
  if wanted ~ '^[a-z0-9_]{3,20}$' and not public.reserved_username(wanted) then
    begin
      insert into public.profiles (id, username, display_name) values (new.id, wanted, shown);
      return new;
    exception when unique_violation then
      null;  -- taken (possibly by a sign-up racing this one): fall through to a generated name
    end;
  end if;
  loop
    begin
      insert into public.profiles (id, username, display_name)
      values (new.id, 'user_' || substr(md5(random()::text || new.id::text), 1, 10), shown);
      return new;
    exception when unique_violation then
      null;
    end;
  end loop;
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
  if new.favorite then
    perform pg_advisory_xact_lock(hashtext('fav:' || new.user_id::text));
  end if;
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
create trigger library_times before insert on public.library_entries
  for each row execute function public.clamp_times();
create trigger library_keep_added before update on public.library_entries
  for each row execute function public.clamp_times();
create trigger library_quota after insert on public.library_entries
  referencing new table as new_rows for each statement execute function public.check_quota(30000);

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
create trigger diary_times before insert or update on public.diary_entries
  for each row execute function public.clamp_times();
create trigger diary_quota after insert on public.diary_entries
  referencing new table as new_rows for each statement execute function public.check_quota(30000);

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
create trigger lists_times before insert or update on public.lists
  for each row execute function public.clamp_times();
create trigger lists_quota after insert on public.lists
  referencing new table as new_rows for each statement execute function public.check_quota(500);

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
  if tg_op = 'UPDATE' and new.list_id = old.list_id then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtext('list:' || new.list_id::text));
  if (select count(*) from public.list_items where list_id = new.list_id) >= 1000 then
    raise exception 'A list can hold 1000 titles' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger list_items_cap before insert or update of list_id on public.list_items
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
create index review_comments_user on public.review_comments (user_id, created_at desc);

-- Comments are stamped by the server and rate-limited: 10 a minute, 300 a day.
create or replace function public.comment_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.created_at := now();
  perform pg_advisory_xact_lock(hashtext('comment:' || new.user_id::text));
  if (select count(*) from public.review_comments where user_id = new.user_id and created_at > now() - interval '1 minute') >= 10
     or (select count(*) from public.review_comments where user_id = new.user_id and created_at > now() - interval '1 day') >= 300 then
    raise exception 'You''re commenting too fast. Try again in a minute.' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger review_comments_guard before insert on public.review_comments
  for each row execute function public.comment_guard();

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

-- A follow is visible to its two people, and to others only when both profiles are public.
create policy "read visible follows" on public.follows for select
  using (follower_id = auth.uid() or followee_id = auth.uid()
         or (public.can_view(follower_id) and public.can_view(followee_id)));
-- Private profiles can't be followed; you can stop following anyone, and remove your own followers.
create policy "follow as yourself" on public.follows for insert to authenticated
  with check (follower_id = auth.uid() and public.can_view(followee_id));
create policy "unfollow or remove follower" on public.follows for delete to authenticated
  using (follower_id = auth.uid() or followee_id = auth.uid());

create policy "read likes on visible reviews" on public.review_likes for select
  using (public.can_view(user_id) and exists (select 1 from public.diary_entries d where d.id = diary_id));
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
