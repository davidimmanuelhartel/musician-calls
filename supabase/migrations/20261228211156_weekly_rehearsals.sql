-- ISO weekdays, Monday = 1. No recurrence is assumed for existing ensembles.
alter table public.ensembles add column rehearsal_days smallint[] not null default '{}',
  add constraint valid_rehearsal_days check (
    rehearsal_days <@ array[1,2,3,4,5,6,7]::smallint[] and cardinality(rehearsal_days)<=7
    and (cardinality(rehearsal_days)=0 or rehearsal_start is not null)
  );

create function public.set_rehearsal(ensemble uuid, days smallint[], starts time, ends time)
returns void language plpgsql security definer set search_path='' as $$
begin
  update public.ensembles set rehearsal_days=array(select distinct day from unnest(days) day order by 1),
    rehearsal_start=starts, rehearsal_end=ends
    where id=ensemble and owner_id=auth.uid();
  if not found then raise exception 'unauthorized'; end if;
end $$;
revoke all on function public.set_rehearsal(uuid,smallint[],time,time) from public,anon;
grant execute on function public.set_rehearsal(uuid,smallint[],time,time) to authenticated;

create or replace function public.save_ensemble(payload jsonb, ensemble uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); eid uuid := ensemble;
begin
  if uid is null or not exists(select 1 from auth.users where id=uid and email_confirmed_at is not null) then raise exception 'unauthorized'; end if;
  if ensemble is null then
    -- A caller-generated ID makes creation retryable without creating duplicate ensembles.
    eid := (payload->>'id')::uuid;
    if exists(select 1 from public.ensembles where id=eid and owner_id=uid) then return eid; end if;
    insert into public.ensembles(id,owner_id,name,venue,address,description,compensation_type,compensation_amount,currency)
    values(eid,uid,btrim(payload->>'name'),payload->>'venue',coalesce(payload->>'address',''),coalesce(payload->>'description',''),payload->>'compensation_type',(payload->>'compensation_amount')::numeric,payload->>'currency');
    insert into public.ensemble_members(ensemble_id,user_id) values(eid,uid);
    insert into public.organizer_profiles(id,name,phone) values(uid,payload->>'organizer_name',nullif(payload->>'organizer_phone','')) on conflict(id) do update set name=excluded.name,phone=excluded.phone;
  else
    if not exists(select 1 from public.ensembles where id=eid and owner_id=uid) then raise exception 'unauthorized'; end if;
    update public.ensembles set name=btrim(payload->>'name'),venue=payload->>'venue',address=coalesce(payload->>'address',''),description=coalesce(payload->>'description',''),compensation_type=payload->>'compensation_type',compensation_amount=(payload->>'compensation_amount')::numeric,currency=payload->>'currency' where id=eid;
  end if;
  update public.ensembles set ensemble_type=coalesce(payload->>'ensemble_type',ensemble_type), seating=coalesce(payload->'seating',seating),
    rehearsal_days=case when payload ? 'rehearsal_days'
      then array(select distinct d::smallint from jsonb_array_elements_text(payload->'rehearsal_days') as days(d) order by 1)
      when payload->>'rehearsal_start' = '' then '{}'::smallint[] else rehearsal_days end,
    rehearsal_start=case when payload ? 'rehearsal_start' then nullif(payload->>'rehearsal_start','')::time else rehearsal_start end,
    rehearsal_end=case when payload ? 'rehearsal_end' then nullif(payload->>'rehearsal_end','')::time else rehearsal_end end
  where id=eid;
  return eid;
end $$;
revoke all on function public.save_ensemble(jsonb,uuid) from public, anon;
grant execute on function public.save_ensemble(jsonb,uuid) to authenticated;
