
create schema if not exists gaba47_private;
revoke all on schema gaba47_private from public, anon, authenticated;
grant usage on schema gaba47_private to authenticated;

create table if not exists gaba47_private.device_links (
  device_id uuid primary key references auth.users(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  linked_at timestamptz not null default now(),
  check (device_id <> profile_id)
);
create index if not exists device_links_profile_idx on gaba47_private.device_links(profile_id);
create table if not exists gaba47_private.recovery_keys (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  digest bytea not null unique,
  issued_at timestamptz not null default now()
);
create table if not exists gaba47_private.recovery_attempts (
  device_id uuid primary key references auth.users(id) on delete cascade,
  window_start timestamptz not null default now(),
  attempts integer not null default 1 check (attempts > 0)
);
alter table gaba47_private.device_links enable row level security;
alter table gaba47_private.recovery_keys enable row level security;
alter table gaba47_private.recovery_attempts enable row level security;
revoke all on all tables in schema gaba47_private from public, anon, authenticated;

create or replace function gaba47_private.current_profile_id()
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); linked uuid;
begin
  if uid is null then return null; end if;
  -- Established original profiles always take precedence; never silently merge two accounts.
  if exists (select 1 from public.profiles p where p.id=uid) then return uid; end if;
  select d.profile_id into linked from gaba47_private.device_links d where d.device_id=uid;
  return coalesce(linked,uid);
end;
$$;
create or replace function gaba47_private.issue_recovery_code()
returns text language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); target uuid; raw_code text;
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  target := gaba47_private.current_profile_id();
  if not exists(select 1 from public.profiles p where p.id=target and p.group_code='47GYM') then raise exception 'Profile required'; end if;
  raw_code := upper(encode(extensions.gen_random_bytes(16),'hex'));
  insert into gaba47_private.recovery_keys(profile_id,digest,issued_at)
  values (target,extensions.digest(raw_code,'sha256'),now())
  on conflict(profile_id) do update set digest=excluded.digest,issued_at=excluded.issued_at;
  return raw_code;
end;
$$;
create or replace function gaba47_private.recover_identity(recovery_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); normalized text; target uuid; current_id uuid; attempt_count integer;
begin
  if uid is null then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
  insert into gaba47_private.recovery_attempts(device_id,window_start,attempts)
  values(uid,now(),1)
  on conflict(device_id) do update set
    attempts=case when gaba47_private.recovery_attempts.window_start < now()-interval '15 minutes' then 1 else least(gaba47_private.recovery_attempts.attempts+1,1000000) end,
    window_start=case when gaba47_private.recovery_attempts.window_start < now()-interval '15 minutes' then now() else gaba47_private.recovery_attempts.window_start end
  returning attempts into attempt_count;
  if attempt_count > 8 then return null; end if;
  normalized := upper(regexp_replace(coalesce(recovery_code,''),'[[:space:]-]','','g'));
  if normalized !~ '^[0-9A-F]{32}$' then return null; end if;
  select k.profile_id into target from gaba47_private.recovery_keys k
    join public.profiles p on p.id=k.profile_id and p.group_code='47GYM'
    where k.digest=extensions.digest(normalized,'sha256') for share of k;
  if target is null then return null; end if;
  current_id := gaba47_private.current_profile_id();
  -- A device already belonging to a profile cannot claim or overwrite another.
  if exists(select 1 from public.profiles p where p.id=uid) or current_id <> uid then
    if current_id=target then return target; else return null; end if;
  end if;
  if uid=target then return target; end if;
  insert into gaba47_private.device_links(device_id,profile_id) values(uid,target)
    on conflict(device_id) do nothing;
  if gaba47_private.current_profile_id()=target then return target; end if;
  return null;
end;
$$;

-- Do not expose privileged functions directly to the Data API.
revoke all on function gaba47_private.current_profile_id() from public, anon, authenticated;
revoke all on function gaba47_private.issue_recovery_code() from public, anon, authenticated;
revoke all on function gaba47_private.recover_identity(text) from public, anon, authenticated;
grant execute on function gaba47_private.current_profile_id(),gaba47_private.issue_recovery_code(),gaba47_private.recover_identity(text) to authenticated;
create or replace function public.gaba47_current_profile_id() returns uuid language sql stable security invoker set search_path='' as $$ select gaba47_private.current_profile_id() $$;
create or replace function public.gaba47_issue_recovery_code() returns text language sql security invoker set search_path='' as $$ select gaba47_private.issue_recovery_code() $$;
create or replace function public.gaba47_recover_identity(recovery_code text) returns uuid language sql security invoker set search_path='' as $$ select gaba47_private.recover_identity(recovery_code) $$;
revoke all on function public.gaba47_current_profile_id(),public.gaba47_issue_recovery_code(),public.gaba47_recover_identity(text) from public,anon,authenticated;
grant execute on function public.gaba47_current_profile_id(),public.gaba47_issue_recovery_code(),public.gaba47_recover_identity(text) to authenticated;

alter policy "users create own profile" on public.profiles with check ((select auth.uid())=id and (select gaba47_private.current_profile_id())=id and group_code='47GYM');
alter policy "users update own profile" on public.profiles using ((select gaba47_private.current_profile_id())=id) with check ((select gaba47_private.current_profile_id())=id and group_code='47GYM');
alter policy "users create own checkins" on public.checkins with check ((select gaba47_private.current_profile_id())=user_id);
alter policy "users delete own checkins" on public.checkins using ((select gaba47_private.current_profile_id())=user_id);
grant update on public.checkins to authenticated;
drop policy if exists "users update own checkins" on public.checkins;
create policy "users update own checkins" on public.checkins for update to authenticated using ((select gaba47_private.current_profile_id())=user_id) with check ((select gaba47_private.current_profile_id())=user_id);
alter policy "users add own likes" on public.likes with check ((select gaba47_private.current_profile_id())=user_id);
alter policy "users remove own likes" on public.likes using ((select gaba47_private.current_profile_id())=user_id);
alter policy "users create own cat profile" on public.cat_profiles with check ((select gaba47_private.current_profile_id())=user_id);
alter policy "users update own cat profile" on public.cat_profiles using ((select gaba47_private.current_profile_id())=user_id) with check ((select gaba47_private.current_profile_id())=user_id);
alter policy "members upload own photos" on storage.objects with check (bucket_id='checkin-photos' and (storage.foldername(name))[1]=(select gaba47_private.current_profile_id())::text);
alter policy "members delete own photos" on storage.objects using (bucket_id='checkin-photos' and (storage.foldername(name))[1]=(select gaba47_private.current_profile_id())::text);

create or replace function public.toggle_checkin_like(target_checkin uuid) returns void language plpgsql security invoker set search_path='' as $$
declare uid uuid := gaba47_private.current_profile_id();
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  if exists(select 1 from public.likes where checkin_id=target_checkin and user_id=uid) then
    delete from public.likes where checkin_id=target_checkin and user_id=uid;
  else
    insert into public.likes(checkin_id,user_id) values(target_checkin,uid) on conflict do nothing;
  end if;
end;
$$;
revoke all on function public.toggle_checkin_like(uuid) from public,anon;
grant execute on function public.toggle_checkin_like(uuid) to authenticated;

create or replace view public.checkins_feed with (security_invoker=true) as
select c.id,c.user_id,p.display_name,c.training_type,
case when array_length(c.body_parts,1)>0 then array_to_string(c.body_parts,' + ')||' · '||c.duration_minutes||'分钟'
else c.training_type||' · '||c.duration_minutes||'分钟' end as details,
c.note,c.photo_url,c.created_at,count(l.user_id)::integer as likes_count,
coalesce(bool_or(l.user_id=(select gaba47_private.current_profile_id())),false) as liked_by_me
from public.checkins c join public.profiles p on p.id=c.user_id left join public.likes l on l.checkin_id=c.id group by c.id,p.display_name;
revoke all on public.checkins_feed from public,anon,authenticated;
grant select on public.checkins_feed to authenticated;
notify pgrst, 'reload schema';
