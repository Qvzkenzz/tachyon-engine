-- Accounts for the web editor. They are Tachyon's own: nobody is added to Supabase's sign-in, so having a Tachyon
-- account gives no access to anything else in the same project. Only the server function can reach these tables.
create table if not exists public.tachyon_users (
  id uuid primary key default gen_random_uuid(), name text not null unique check (name = lower(name)), shown text not null, salt text not null, pass text not null, code_hash text not null, link text, made timestamptz not null default now()
);
create table if not exists public.tachyon_sessions (
  hash text primary key, usr uuid not null references public.tachyon_users on delete cascade, made timestamptz not null default now(), used timestamptz not null default now()
);
create table if not exists public.tachyon_games (
  usr uuid not null references public.tachyon_users on delete cascade, id text not null, name text not null, rev integer not null default 1, doc jsonb not null, files jsonb not null default '{}', pic text, updated timestamptz not null default now(), primary key (usr, id)
);
create table if not exists public.tachyon_tries (n bigint generated always as identity primary key, what text not null, who text not null, name text, at timestamptz not null default now());
create index if not exists tachyon_sessions_usr on public.tachyon_sessions (usr);
create index if not exists tachyon_tries_who on public.tachyon_tries (what, who, at);
create index if not exists tachyon_tries_name on public.tachyon_tries (what, name, at);
alter table public.tachyon_users enable row level security;
alter table public.tachyon_sessions enable row level security;
alter table public.tachyon_games enable row level security;
alter table public.tachyon_tries enable row level security;
revoke all on public.tachyon_users, public.tachyon_sessions, public.tachyon_games, public.tachyon_tries from anon, authenticated;
grant select, insert, update, delete on public.tachyon_users, public.tachyon_sessions, public.tachyon_games, public.tachyon_tries to service_role;

-- the pictures, sounds and models. Private, with no policies: files go up and down through signed addresses only
insert into storage.buckets (id, name, public, file_size_limit) values ('tachyon-games', 'tachyon-games', false, 20971520) on conflict (id) do nothing;

-- may this go ahead? Counts it at the same time. "in": signing in or using a recovery code. "join": a new account
create or replace function public.tachyon_may(p_what text, p_who text, p_name text) returns boolean language plpgsql set search_path = '' as $$
begin
  delete from public.tachyon_tries where at < now() - interval '1 day';
  if p_what = 'in' and ((select count(*) from public.tachyon_tries where what = 'in' and name = p_name and at > now() - interval '15 minutes') >= 12
    or (select count(*) from public.tachyon_tries where what = 'in' and who = p_who and at > now() - interval '15 minutes') >= 40) then return false; end if;
  if p_what = 'join' and ((select count(*) from public.tachyon_tries where what = 'join' and who = p_who and at > now() - interval '1 hour') >= 8
    or (select count(*) from public.tachyon_tries where what = 'join' and at > now() - interval '1 hour') >= 100
    or (select count(*) from public.tachyon_users) >= 5000) then return false; end if;
  insert into public.tachyon_tries (what, who, name) values (p_what, p_who, p_name);
  return true;
end $$;

-- who a session belongs to. It ends after 90 days without use
create or replace function public.tachyon_me(p_hash text) returns jsonb language plpgsql set search_path = '' as $$
declare u uuid;
begin
  update public.tachyon_sessions set used = now() where hash = p_hash and used > now() - interval '90 days' returning usr into u;
  if u is null then return null; end if;
  return (select jsonb_build_object('id', t.id, 'name', t.shown, 'link', t.link) from public.tachyon_users t where t.id = u);
end $$;

-- save a game. p_rev is the version the editor last saw. When another device saved in between, that version is kept as a
-- game of its own, so nothing is lost. Gives { rev, kept } or { full }
create or replace function public.tachyon_put(p_usr uuid, p_id text, p_rev integer, p_name text, p_doc jsonb, p_files jsonb, p_pic text) returns jsonb language plpgsql set search_path = '' as $$
declare g public.tachyon_games; k boolean := false; n integer;
begin
  perform 1 from public.tachyon_users where id = p_usr for update;
  select * into g from public.tachyon_games where usr = p_usr and id = p_id;
  if g.id is null then
    if (select count(*) from public.tachyon_games where usr = p_usr) >= 60 or pg_total_relation_size('public.tachyon_games') > 120000000 then return '{"full": true}'; end if;
  elsif g.rev <> p_rev and g.doc <> p_doc then
    insert into public.tachyon_games (usr, id, name, doc, files, pic) values (p_usr, substr(md5(p_id || g.rev || clock_timestamp()), 1, 14), left(g.name, 60) || ' (other device)', jsonb_set(g.doc, '{name}', to_jsonb(left(g.name, 60) || ' (other device)')), g.files, g.pic);
    k := true;
  end if;
  insert into public.tachyon_games as t (usr, id, name, doc, files, pic) values (p_usr, p_id, p_name, p_doc, p_files, p_pic)
    on conflict (usr, id) do update set name = p_name, doc = p_doc, files = p_files, pic = coalesce(p_pic, t.pic), rev = t.rev + 1, updated = now() returning rev into n;
  return jsonb_build_object('rev', n, 'kept', k);
end $$;

-- what is stored: this person's files, and the room everybody takes together
create or replace function public.tachyon_space(p_usr uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'all', coalesce(sum((o.metadata->>'size')::bigint), 0),
    'mine', coalesce(jsonb_object_agg(split_part(o.name, '/', 2), jsonb_build_array((o.metadata->>'size')::bigint, extract(epoch from now() - o.created_at)::integer)) filter (where split_part(o.name, '/', 1) = p_usr::text), '{}'))
  from storage.objects o where o.bucket_id = 'tachyon-games'
$$;
revoke all on function public.tachyon_may(text, text, text), public.tachyon_me(text), public.tachyon_put(uuid, text, integer, text, jsonb, jsonb, text), public.tachyon_space(uuid) from public, anon, authenticated;
grant execute on function public.tachyon_may(text, text, text), public.tachyon_me(text), public.tachyon_put(uuid, text, integer, text, jsonb, jsonb, text), public.tachyon_space(uuid) to service_role;
