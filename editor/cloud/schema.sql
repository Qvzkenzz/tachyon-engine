-- Tables for the online AI link. Only the server function can reach them: row level security is on and there are no
-- policies, so the public key that is in the web page can read and write nothing here.
create table if not exists public.tachyon_rooms (
  id uuid primary key, key_hash text not null unique, edit_hash text not null unique, doc jsonb not null, space text not null default 'Main', rev integer not null default 1,
  by text not null default 'user', made timestamptz not null default now(), used timestamptz not null default now(), changed timestamptz not null default now(), calls integer not null default 0, calls_at timestamptz not null default now(), who text
);
create table if not exists public.tachyon_edits (
  room uuid not null references public.tachyon_rooms on delete cascade, rev integer not null, list jsonb not null, back jsonb, by text not null, why text, undone boolean not null default false, at timestamptz not null default now(), primary key (room, rev)
);
create table if not exists public.tachyon_jobs (
  n bigint generated always as identity primary key, room uuid not null references public.tachyon_rooms on delete cascade, name text not null, args jsonb not null, state text not null default 'new', result jsonb, at timestamptz not null default now()
);
alter table public.tachyon_rooms set (autovacuum_vacuum_scale_factor = 0, autovacuum_vacuum_threshold = 40, toast.autovacuum_vacuum_scale_factor = 0, toast.autovacuum_vacuum_threshold = 400);
alter table public.tachyon_edits set (autovacuum_vacuum_scale_factor = 0, autovacuum_vacuum_threshold = 100, toast.autovacuum_vacuum_scale_factor = 0, toast.autovacuum_vacuum_threshold = 400);
alter table public.tachyon_jobs set (autovacuum_vacuum_scale_factor = 0, autovacuum_vacuum_threshold = 40, toast.autovacuum_vacuum_scale_factor = 0, toast.autovacuum_vacuum_threshold = 400);
create index if not exists tachyon_jobs_room on public.tachyon_jobs (room, state, n);
create index if not exists tachyon_rooms_who on public.tachyon_rooms (who, made);
create index if not exists tachyon_rooms_used on public.tachyon_rooms (used);
alter table public.tachyon_rooms enable row level security;
alter table public.tachyon_edits enable row level security;
alter table public.tachyon_jobs enable row level security;
revoke all on public.tachyon_rooms, public.tachyon_edits, public.tachyon_jobs from anon, authenticated;
grant select, insert, update, delete on public.tachyon_rooms, public.tachyon_edits, public.tachyon_jobs to service_role;

-- one link for all the games of one person. "open" is the game that is open in their editor, "told" the one their AI saw last
create table if not exists public.tachyon_hubs (
  id uuid primary key, key_hash text not null unique, open uuid, told uuid, made timestamptz not null default now(), used timestamptz not null default now(), who text
);
alter table public.tachyon_rooms add column if not exists hub uuid references public.tachyon_hubs on delete cascade;
create index if not exists tachyon_rooms_hub on public.tachyon_rooms (hub);
create index if not exists tachyon_hubs_who on public.tachyon_hubs (who, made);
alter table public.tachyon_hubs enable row level security;
revoke all on public.tachyon_hubs from anon, authenticated;
grant select, insert, update, delete on public.tachyon_hubs to service_role;

-- how much room all of this takes, in bytes
create or replace function public.tachyon_size() returns bigint language sql stable set search_path = '' as $$
  select pg_total_relation_size('public.tachyon_rooms') + pg_total_relation_size('public.tachyon_edits') + pg_total_relation_size('public.tachyon_jobs')
$$;

-- open a room by its key and count the call. More than p_most calls in a minute gives back a room with "busy" set
create or replace function public.tachyon_open(p_hash text, p_side text, p_doc boolean, p_most integer) returns jsonb language plpgsql set search_path = '' as $$
declare r public.tachyon_rooms; b public.tachyon_hubs;
begin
  if p_side = 'ai' then
    update public.tachyon_hubs h set used = now() where h.key_hash = p_hash returning h.* into b;
  end if;
  update public.tachyon_rooms t set used = now(), calls = case when t.calls_at < now() - interval '1 minute' then 1 else t.calls + 1 end, calls_at = case when t.calls_at < now() - interval '1 minute' then now() else t.calls_at end
    where (b.id is not null and t.id = b.open and t.hub = b.id) or (b.id is null and p_side = 'ai' and t.key_hash = p_hash) or (p_side = 'editor' and t.edit_hash = p_hash) returning t.* into r;
  if r.id is null then return case when b.id is not null then jsonb_build_object('hub', b.id, 'none', true) end; end if;
  return jsonb_build_object('id', r.id, 'rev', r.rev, 'space', r.space, 'by', r."by", 'changed', extract(epoch from r.changed) * 1000, 'busy', r.calls > p_most, 'hub', b.id, 'told', b.told, 'name', r.doc->>'name', 'doc', case when p_doc then r.doc end);
end $$;

-- save a change, but only when nobody else got there first. Gives the new number, 0 when somebody did, -1 when it is full.
-- Keeps the last 150 changes of a game, and at most about 4 MB of them
create or replace function public.tachyon_swap(p_room uuid, p_rev integer, p_doc jsonb, p_space text, p_list jsonb, p_back jsonb, p_by text, p_why text) returns integer language plpgsql set search_path = '' as $$
declare n integer;
begin
  if pg_column_size(p_doc) > 60000 and public.tachyon_size() > 200000000 then return -1; end if;
  update public.tachyon_rooms set doc = p_doc, space = p_space, rev = rev + 1, by = p_by, changed = now(), used = now() where id = p_room and rev = p_rev returning rev into n;
  if n is null then return 0; end if;
  insert into public.tachyon_edits (room, rev, list, back, by, why) values (p_room, n, p_list, p_back, p_by, p_why);
  delete from public.tachyon_edits e using (
    select x.rev, sum(pg_column_size(x.list) + coalesce(pg_column_size(x.back), 0)) over (order by x.rev desc) as total from public.tachyon_edits x where x.room = p_room
  ) s where e.room = p_room and e.rev = s.rev and e.rev < n and (e.rev <= n - 150 or s.total > 4000000);
  return n;
end $$;

-- a new room. Refuses when one address or everybody together makes too many, or when it is full. Clears out rooms nobody
-- has used for a month
create or replace function public.tachyon_new(p_id uuid, p_key text, p_edit text, p_doc jsonb, p_space text, p_who text) returns boolean language plpgsql set search_path = '' as $$
begin
  delete from public.tachyon_rooms where used < now() - interval '30 days';
  delete from public.tachyon_jobs where at < now() - interval '10 minutes';
  if (select count(*) from public.tachyon_rooms where who = p_who and made > now() - interval '1 hour') >= 40
    or (select count(*) from public.tachyon_rooms where made > now() - interval '1 hour') >= 400
    or (select count(*) from public.tachyon_rooms) >= 2000 or public.tachyon_size() > 150000000 then return false; end if;
  insert into public.tachyon_rooms (id, key_hash, edit_hash, doc, space, who) values (p_id, p_key, p_edit, p_doc, p_space, p_who); return true;
end $$;

-- a new link for all games. An older link for one game (p_edit is its editor key) can become one, so its address stays the same
create or replace function public.tachyon_hub(p_id uuid, p_key text, p_edit text, p_who text) returns boolean language plpgsql set search_path = '' as $$
begin
  if p_edit is not null then
    if not exists (select 1 from public.tachyon_rooms where key_hash = p_key and edit_hash = p_edit) then return false; end if;
    if exists (select 1 from public.tachyon_hubs where key_hash = p_key) then return true; end if;
  end if;
  delete from public.tachyon_hubs where used < now() - interval '180 days';
  if (select count(*) from public.tachyon_hubs where who = p_who and made > now() - interval '1 hour') >= 12
    or (select count(*) from public.tachyon_hubs) >= 5000 then return false; end if;
  insert into public.tachyon_hubs (id, key_hash, who) values (p_id, p_key, p_who); return true;
end $$;

-- put a game under a link, and with p_open say that it is the open one. No p_edit: no game is open
create or replace function public.tachyon_join(p_key text, p_edit text, p_open boolean) returns jsonb language plpgsql set search_path = '' as $$
declare h uuid; k uuid;
begin
  select id into h from public.tachyon_hubs where key_hash = p_key;
  if h is null then return jsonb_build_object('hub', false, 'room', false); end if;
  if p_edit is not null then
    update public.tachyon_rooms set hub = h, used = now() where edit_hash = p_edit returning id into k;
  end if;
  if p_open then update public.tachyon_hubs set open = k, used = now() where id = h; end if;
  return jsonb_build_object('hub', true, 'room', k is not null);
end $$;

-- count one 3D model made online. 80 a day for one link and 200 for everybody, so the free Blender time lasts the month
create table if not exists public.tachyon_makes (n bigint generated always as identity primary key, hub uuid not null, at timestamptz not null default now());
create index if not exists tachyon_makes_at on public.tachyon_makes (at);
alter table public.tachyon_makes enable row level security;
revoke all on public.tachyon_makes from anon, authenticated;
grant select, insert, delete on public.tachyon_makes to service_role;
create or replace function public.tachyon_make(p_key text) returns text language plpgsql set search_path = '' as $$
declare h uuid;
begin
  select id into h from public.tachyon_hubs where key_hash = p_key;
  if h is null then return 'none'; end if;
  delete from public.tachyon_makes where at < now() - interval '1 day';
  if (select count(*) from public.tachyon_makes where hub = h) >= 80 then return 'link'; end if;
  if (select count(*) from public.tachyon_makes) >= 200 then return 'all'; end if;
  insert into public.tachyon_makes (hub) values (h);
  return 'ok';
end $$;

-- something only an open editor can do, for the next open editor. 0 when too much is waiting already
create or replace function public.tachyon_ask(p_room uuid, p_name text, p_args jsonb) returns bigint language plpgsql set search_path = '' as $$
declare k bigint;
begin
  delete from public.tachyon_jobs where room = p_room and at < now() - interval '4 minutes';
  if (select count(*) from public.tachyon_jobs where room = p_room) >= 6 then return 0; end if;
  insert into public.tachyon_jobs (room, name, args) values (p_room, p_name, p_args) returning n into k; return k;
end $$;

-- hand the next waiting job to the open editor
create or replace function public.tachyon_take(p_room uuid) returns jsonb language sql set search_path = '' as $$
  update public.tachyon_jobs set state = 'taken' where n = (select n from public.tachyon_jobs where room = p_room and state = 'new' and at > now() - interval '2 minutes' order by n limit 1 for update skip locked) returning jsonb_build_object('n', n, 'name', name, 'args', args)
$$;
revoke all on function public.tachyon_open(text, text, boolean, integer), public.tachyon_swap(uuid, integer, jsonb, text, jsonb, jsonb, text, text), public.tachyon_new(uuid, text, text, jsonb, text, text), public.tachyon_take(uuid), public.tachyon_ask(uuid, text, jsonb), public.tachyon_size(), public.tachyon_hub(uuid, text, text, text), public.tachyon_join(text, text, boolean), public.tachyon_make(text) from public, anon, authenticated;
grant execute on function public.tachyon_open(text, text, boolean, integer), public.tachyon_swap(uuid, integer, jsonb, text, jsonb, jsonb, text, text), public.tachyon_new(uuid, text, text, jsonb, text, text), public.tachyon_take(uuid), public.tachyon_ask(uuid, text, jsonb), public.tachyon_size(), public.tachyon_hub(uuid, text, text, text), public.tachyon_join(text, text, boolean), public.tachyon_make(text) to service_role;
