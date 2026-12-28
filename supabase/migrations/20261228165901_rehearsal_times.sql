-- Store local wall times on the ensemble. Calls keep their own dated snapshot.
alter table public.ensembles
  add column rehearsal_start time,
  add column rehearsal_end time,
  add constraint rehearsal_range check (
    (rehearsal_start is null and rehearsal_end is null) or
    (rehearsal_start is not null and rehearsal_end is not null and
     rehearsal_start < rehearsal_end and rehearsal_end < time '24:00')
  );
alter table public.calls add column end_at timestamptz,
  add constraint call_range check (end_at is null or (
    end_at > call_at and (performance_at is null or performance_at <= end_at)
    and (end_at at time zone 'Europe/Copenhagen')::date = (call_at at time zone 'Europe/Copenhagen')::date
  ));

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
    rehearsal_start=case when payload ? 'rehearsal_start' then nullif(payload->>'rehearsal_start','')::time else rehearsal_start end,
    rehearsal_end=case when payload ? 'rehearsal_end' then nullif(payload->>'rehearsal_end','')::time else rehearsal_end end
  where id=eid;
  return eid;
end $$;
revoke all on function public.save_ensemble(jsonb,uuid) from public, anon;
grant execute on function public.save_ensemble(jsonb,uuid) to authenticated;


-- Fees and practical information belong to individual calls.
create or replace function public.publish_call(payload jsonb, files jsonb default '[]') returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); cid uuid := (payload->>'id')::uuid; eid uuid := (payload->>'ensemble_id')::uuid; f jsonb; user_email text; e public.ensembles; profile public.organizer_profiles;
begin
  if uid is null then raise exception 'unauthorized'; end if;
  -- Lock the workspace while checking membership, also serializing against removal.
  select * into e from public.ensembles where id=eid for update;
  if e.id is null or not public.is_ensemble_member(eid) then raise exception 'unauthorized'; end if;
  select email into user_email from auth.users where id=uid and email_confirmed_at is not null;
  select * into profile from public.organizer_profiles where id=uid;
  if user_email is null or profile.id is null then raise exception 'unauthorized'; end if;
  if exists(select 1 from public.calls where id=cid and organizer_id=uid and ensemble_id=eid) then return cid; end if;
  if coalesce((payload->>'performance_at')::timestamptz,(payload->>'call_at')::timestamptz) <= now() then raise exception 'expired'; end if;
  if jsonb_typeof(files) <> 'array' or jsonb_array_length(files) > 10 then raise exception 'invalid_files'; end if;
  insert into public.calls(id,organizer_id,ensemble_id,ensemble_name,instrument,position,call_at,end_at,performance_at,venue,address,repertoire,description,compensation_type,compensation_amount,currency)
  values(cid,uid,eid,e.name,payload->>'instrument',nullif(payload->>'position',''),(payload->>'call_at')::timestamptz,(payload->>'end_at')::timestamptz,(payload->>'performance_at')::timestamptz,coalesce(payload->>'venue',e.venue),coalesce(payload->>'address',e.address),nullif(payload->>'repertoire',''),coalesce(payload->>'description',''),coalesce(payload->>'compensation_type','negotiable'),case when payload ? 'compensation_type' then (payload->>'compensation_amount')::numeric else null end,case when payload ? 'compensation_type' then payload->>'currency' else null end);
  insert into public.call_contacts(call_id,name,email,phone) values(cid,profile.name,user_email,profile.phone);
  for f in select * from jsonb_array_elements(files) loop
    if f->>'storage_path' not like uid::text || '/' || cid::text || '/%' then raise exception 'invalid_files'; end if;
    if not exists(select 1 from storage.objects where bucket_id='call-pdfs' and name=f->>'storage_path' and (metadata->>'size')::bigint=(f->>'size')::bigint and metadata->>'mimetype'='application/pdf') then raise exception 'invalid_files'; end if;
    insert into public.attachments(call_id,filename,storage_path,size,content_type) values(cid,f->>'filename',f->>'storage_path',(f->>'size')::integer,'application/pdf');
  end loop;
  return cid;
end $$;
