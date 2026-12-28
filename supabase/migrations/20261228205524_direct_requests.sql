-- Profile preferences belong to the signed-in musician, across all ensembles.
alter table public.organizer_profiles add column instrument text
  check (length(instrument) between 1 and 40);
grant insert(id,name,phone,instrument), update(id,name,phone,instrument) on public.organizer_profiles to authenticated;
create policy insert_own_profile on public.organizer_profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy update_own_profile on public.organizer_profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Retain the recipient identifier after directory removal so a request never
-- becomes a general call. Removing a contact still revokes the private link.
alter table public.calls add column direct_recipient uuid;

create function public.check_direct_recipient() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if exists (select 1 from public.calls where id=new.call_id and direct_recipient is not null
      and direct_recipient <> new.substitute_id) then raise exception 'invalid_recipient'; end if;
  return new;
end $$;
revoke all on function public.check_direct_recipient() from public,anon,authenticated;
create trigger direct_recipient_only before insert or update on public.call_invitations
  for each row execute function public.check_direct_recipient();

-- One transaction creates the dated snapshot and the one-person reply link.
create function public.request_substitute(ensemble uuid, recipient uuid, starts timestamptz,
  ends timestamptz, expected jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  player public.ensemble_substitutes;
  request_id uuid := gen_random_uuid();
  token text;
begin
  perform 1 from public.ensembles where id=ensemble for update;
  if not public.is_ensemble_member(ensemble) then raise exception 'unauthorized'; end if;
  select * into player from public.ensemble_substitutes where id=recipient and ensemble_id=ensemble;
  if player.id is null or player.name is distinct from (expected->>'name')
    or player.instrument is distinct from (expected->>'instrument')
    or player.phone is distinct from (expected->>'phone')
    or player.email is distinct from (expected->>'email')
    then raise exception 'invalid_recipient'; end if;
  perform public.publish_call(jsonb_build_object('id',request_id,'ensemble_id',ensemble,
    'instrument',player.instrument,'call_at',starts,'end_at',ends));
  update public.calls set direct_recipient=recipient where id=request_id;
  token := public.invite_substitute(request_id,recipient);
  return (select jsonb_build_object('id',c.id,'token',token,'ensemble_name',c.ensemble_name,
    'venue',c.venue,'sender',cc.name) from public.calls c join public.call_contacts cc on cc.call_id=c.id
    where c.id=request_id);
end $$;
revoke all on function public.request_substitute(uuid,uuid,timestamptz,timestamptz,jsonb) from public,anon;
grant execute on function public.request_substitute(uuid,uuid,timestamptz,timestamptz,jsonb) to authenticated;
