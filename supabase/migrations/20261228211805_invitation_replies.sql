-- Phone-only contacts can reply. The existing per-call/substitute unique index
-- covers them even without email. Keep all existing response records intact.
alter table public.responses
  alter column email drop not null,
  drop constraint responses_availability_check,
  add constraint responses_availability_check check (availability in ('available','unavailable','maybe'));

create or replace function public.submit_response(payload jsonb, ip_hash text) returns void
language plpgsql security definer set search_path='' as $$
declare c public.calls; s public.ensemble_substitutes; eid uuid; attempt_count integer;
begin
 select ensemble_id into eid from public.calls where id=(payload->>'call_id')::uuid;
 perform 1 from public.ensembles where id=eid for update;
 select * into c from public.calls where id=(payload->>'call_id')::uuid for update;
 select s1.* into s from public.ensemble_substitutes s1 join public.call_invitations i on i.substitute_id=s1.id
 where i.call_id=c.id and s1.ensemble_id=eid and s1.instrument=c.instrument and i.expires_at>now()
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
 and exists(select 1 from public.ensemble_substitutes s where s.id=r.substitute_id and s.ensemble_id=eid and s.instrument=c.instrument);
 if not found then raise exception 'invalid_response'; end if;
 update public.calls set status='filled',filled_at=now() where id=c.id;
end $$;
