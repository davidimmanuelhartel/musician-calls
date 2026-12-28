-- Direct invitations are tied to the exact contact. Section calls still require an instrument match.
create or replace function public.invite_substitute(call_id uuid, substitute uuid) returns text
language plpgsql security definer set search_path='' as $$
declare c public.calls; eid uuid; token text := replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
begin
 select ensemble_id into eid from public.calls where id=call_id;
 perform 1 from public.ensembles where id=eid for update;
 if not public.is_ensemble_member(eid) then raise exception 'unauthorized'; end if;
 select * into c from public.calls where id=call_id for update;
 if c.status<>'open' or c.event_at<=now() then raise exception 'closed'; end if;
 if c.direct_recipient is not null and c.direct_recipient <> substitute then raise exception 'invalid_recipient'; end if;
 if not exists(select 1 from public.ensemble_substitutes s where s.id=substitute and s.ensemble_id=eid and ((c.direct_recipient is null and s.instrument=c.instrument) or c.direct_recipient=s.id)) then raise exception 'invalid_substitute'; end if;
 insert into public.call_invitations(call_id,substitute_id,token_hash,expires_at)
 values(c.id,substitute,encode(extensions.digest(token,'sha256'),'hex'),c.event_at+interval '7 days')
 on conflict on constraint call_invitations_pkey do update set token_hash=excluded.token_hash,expires_at=excluded.expires_at,created_at=now();
 return token;
end $$;

create or replace function public.submit_response(payload jsonb, ip_hash text) returns void
language plpgsql security definer set search_path='' as $$
declare c public.calls; s public.ensemble_substitutes; eid uuid; attempt_count integer;
begin
 select ensemble_id into eid from public.calls where id=(payload->>'call_id')::uuid;
 perform 1 from public.ensembles where id=eid for update;
 select * into c from public.calls where id=(payload->>'call_id')::uuid for update;
 select s1.* into s from public.ensemble_substitutes s1 join public.call_invitations i on i.substitute_id=s1.id
 where i.call_id=c.id and s1.ensemble_id=eid and ((c.direct_recipient is null and s1.instrument=c.instrument) or c.direct_recipient=s1.id) and i.expires_at>now()
 and i.token_hash=encode(extensions.digest(payload->>'invite_token','sha256'),'hex');
 if s.id is null then raise exception 'invalid_invitation'; end if;
 if c.status<>'open' or c.event_at<=now() then raise exception 'closed'; end if;
 perform pg_advisory_xact_lock(hashtextextended(ip_hash,0));
 delete from public.response_rate_limits where created_at<now()-interval '1 hour';
 select count(*) into attempt_count from public.response_rate_limits r where r.ip_hash=submit_response.ip_hash and created_at>now()-interval '10 minutes';
 if attempt_count>=5 then raise exception 'rate_limited'; end if;
 -- A correction must match the response actually shown to this invitee.
 if payload->>'previous' is not null then
   update public.responses r set availability=payload->>'availability'
    where r.call_id=c.id and r.substitute_id=s.id and not r.selected
      and r.availability=payload->>'previous';
   if not found then raise exception 'stale_response'; end if;
 else
   insert into public.responses(call_id,substitute_id,name,email,phone,message,availability)
   values(c.id,s.id,s.name,s.email,s.phone,nullif(payload->>'message',''),payload->>'availability');
 end if;
 insert into public.response_rate_limits(ip_hash) values(submit_response.ip_hash);
end $$;
-- Existing grants remain service-role-only; there is no public response bypass.

create or replace function public.select_musician(call_id uuid, response_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare c public.calls; eid uuid;
begin
 select ensemble_id into eid from public.calls where id=call_id;
 perform 1 from public.ensembles where id=eid for update;
 if not public.is_ensemble_member(eid) then raise exception 'unauthorized'; end if;
 select * into c from public.calls where id=call_id for update;
 if c.id is null or c.status<>'open' or c.event_at<=now() then raise exception 'closed'; end if;
 update public.responses r set selected=true where r.id=response_id and r.call_id=c.id and r.availability='available'
 and exists(select 1 from public.ensemble_substitutes s where s.id=r.substitute_id and s.ensemble_id=eid and ((c.direct_recipient is null and s.instrument=c.instrument) or c.direct_recipient=s.id));
 if not found then raise exception 'invalid_response'; end if;
 update public.calls set status='filled',filled_at=now() where id=c.id;
end $$;

-- Store the selected number in the existing position snapshot. A blank overrides the default.
create or replace function public.request_substitute(ensemble uuid, recipient uuid, starts timestamptz,
  ends timestamptz, expected jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  player public.ensemble_substitutes;
  request_id uuid := gen_random_uuid();
  token text;
  part text := nullif(expected->>'part_number','');
begin
  perform 1 from public.ensembles where id=ensemble for update;
  if not public.is_ensemble_member(ensemble) then raise exception 'unauthorized'; end if;
  select * into player from public.ensemble_substitutes where id=recipient and ensemble_id=ensemble;
  if player.id is null or player.name is distinct from (expected->>'name')
    or player.instrument is distinct from (expected->>'instrument')
    or player.phone is distinct from (expected->>'phone')
    or player.email is distinct from (expected->>'email')
    then raise exception 'invalid_recipient'; end if;
  if part is not null and part !~ '^[1-9][0-9]?$' then raise exception 'invalid_part'; end if;
  perform public.publish_call(jsonb_build_object('id',request_id,'ensemble_id',ensemble,
    'instrument',coalesce(expected->>'requested_instrument',player.instrument),'position',part,'call_at',starts,'end_at',ends));
  update public.calls set direct_recipient=recipient where id=request_id;
  token := public.invite_substitute(request_id,recipient);
  return (select jsonb_build_object('id',c.id,'token',token,'ensemble_name',c.ensemble_name,
    'instrument',c.instrument,'position',c.position,'venue',c.venue,'sender',cc.name) from public.calls c join public.call_contacts cc on cc.call_id=c.id
    where c.id=request_id);
end $$;
revoke all on function public.request_substitute(uuid,uuid,timestamptz,timestamptz,jsonb) from public,anon;
grant execute on function public.request_substitute(uuid,uuid,timestamptz,timestamptz,jsonb) to authenticated;
