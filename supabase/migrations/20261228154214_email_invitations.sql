-- The directory form sends an empty string for a missing phone.
alter table public.ensemble_substitutes
  drop constraint ensemble_substitutes_phone_check,
  add constraint ensemble_substitutes_phone_check check (
    length(btrim(phone)) between 3 and 40 or (phone = '' and email is not null)
  );

-- Serialize with directory edits and other invitations before preparing a draft.
create function public.prepare_invitation(
  target_call uuid, recipient uuid, expected_email text, expected_phone text, replace_existing boolean
) returns text language plpgsql security definer set search_path = '' as $$
declare eid uuid;
begin
  select ensemble_id into eid from public.calls where id = target_call;
  perform 1 from public.ensembles where id = eid for update;
  if not public.is_ensemble_member(eid) or not exists (
    select 1 from public.ensemble_substitutes where id = recipient and ensemble_id = eid
      and coalesce(email, '') = expected_email and phone = expected_phone
  ) then raise exception 'invalid_recipient'; end if;

  if not replace_existing and exists (
    select 1 from public.call_invitations where call_id = target_call and substitute_id = recipient
  ) then raise exception 'already_invited'; end if;
  return public.invite_substitute(target_call, recipient);
end $$;
revoke all on function public.prepare_invitation(uuid,uuid,text,text,boolean) from public,anon;
grant execute on function public.prepare_invitation(uuid,uuid,text,text,boolean) to authenticated;
