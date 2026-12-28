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
    'instrument',player.instrument,'position',part,'call_at',starts,'end_at',ends));
  update public.calls set direct_recipient=recipient where id=request_id;
  token := public.invite_substitute(request_id,recipient);
  return (select jsonb_build_object('id',c.id,'token',token,'ensemble_name',c.ensemble_name,
    'position',c.position,'venue',c.venue,'sender',cc.name) from public.calls c join public.call_contacts cc on cc.call_id=c.id
    where c.id=request_id);
end $$;
revoke all on function public.request_substitute(uuid,uuid,timestamptz,timestamptz,jsonb) from public,anon;
grant execute on function public.request_substitute(uuid,uuid,timestamptz,timestamptz,jsonb) to authenticated;
