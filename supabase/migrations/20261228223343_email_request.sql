-- Serialize outgoing requests per member, including submissions from two tabs.
create function public.request_by_email(ensemble uuid, recipient uuid, starts timestamptz,
  ends timestamptz, expected jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid := auth.uid(); request jsonb;
begin
  if uid is null or not public.is_ensemble_member(ensemble) then raise exception 'unauthorized'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 1));
  if (select count(*) from public.calls where organizer_id=uid and direct_recipient is not null
      and published_at > now()-interval '1 hour') >= 30 then raise exception 'rate_limited'; end if;
  if exists(select 1 from public.calls where organizer_id=uid and ensemble_id=ensemble
      and direct_recipient=recipient and call_at=starts and published_at > now()-interval '5 minutes')
    then raise exception 'recent_request'; end if;

  -- request_substitute checks the saved contact under the ensemble lock.
  if nullif(expected->>'email','') is null then raise exception 'invalid_recipient'; end if;
  request := public.request_substitute(ensemble, recipient, starts, ends, expected);
  return request || (select jsonb_build_object('email',s.email,'address',c.address)
    from public.calls c join public.ensemble_substitutes s on s.id=c.direct_recipient
    where c.id=(request->>'id')::uuid);
end $$;
revoke all on function public.request_by_email(uuid,uuid,timestamptz,timestamptz,jsonb) from public,anon;
grant execute on function public.request_by_email(uuid,uuid,timestamptz,timestamptz,jsonb) to authenticated;
