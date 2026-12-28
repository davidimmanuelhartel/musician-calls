-- Profile preferences remain private. Only explicit ensemble assignments are shared.
alter table public.ensemble_members
  add column instrument text check (instrument in (
    'saxophone','harp','euphonium','cornet','flugelhorn','tenor_horn','baritone_horn',
    'guitar','bass_guitar','violin','viola','cello','double_bass','flute','oboe',
    'clarinet','bassoon','horn','trumpet','trombone','bass_trombone','tuba',
    'percussion','drums','piano','other'
  )),
  add column part_number smallint check (part_number is null or
    (instrument is not null and part_number between 1 and 99));

create function public.member_roster(ensemble uuid)
returns table(user_id uuid, name text, joined_at timestamptz, instrument text, part_number smallint)
language sql stable security invoker set search_path='' as $$
  select r.user_id,r.name,r.joined_at,m.instrument,m.part_number
  from public.ensemble_roster(ensemble) r
  join public.ensemble_members m on m.ensemble_id=ensemble and m.user_id=r.user_id
  order by r.joined_at;
$$;

create function public.save_member_profile(ensemble uuid, member_name text, member_phone text,
  player_instrument text, player_part integer) returns void
language plpgsql security definer set search_path='' as $$
begin
  update public.ensemble_members
    set instrument=nullif(player_instrument,''), part_number=player_part
    where ensemble_id=ensemble and user_id=auth.uid();
  if not found then raise exception 'unauthorized'; end if;
  insert into public.organizer_profiles(id,name,phone)
    values(auth.uid(),btrim(member_name),nullif(member_phone,''))
    on conflict(id) do update set name=excluded.name,phone=excluded.phone;
end $$;

create function public.join_with_part(token text, member_name text, member_phone text,
  player_instrument text, player_part integer) returns uuid
language plpgsql security definer set search_path='' as $$
declare eid uuid;
begin
  eid := public.join_ensemble(token,member_name,member_phone);
  -- Reopening an invitation must not reset an existing part.
  update public.ensemble_members
    set instrument=nullif(player_instrument,''), part_number=player_part
    where ensemble_id=eid and user_id=auth.uid() and instrument is null;
  return eid;
end $$;

revoke all on function public.member_roster(uuid),
  public.save_member_profile(uuid,text,text,text,integer),
  public.join_with_part(text,text,text,text,integer) from public,anon;
grant execute on function public.member_roster(uuid),
  public.save_member_profile(uuid,text,text,text,integer),
  public.join_with_part(text,text,text,text,integer) to authenticated;
