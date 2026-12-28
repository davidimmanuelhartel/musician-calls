'use client';
import { MemberPart } from './member-part';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { dictionary, type Locale } from '@/lib/i18n';
import { updateProfile } from '@/app/substitute-actions';
export function ProfileForm({
  locale,
  profile,
  back,
  ensemble,
}: {
  locale: Locale;
  profile: { name: string; phone: string; instrument: string };
  back: string;
  ensemble?: { id: string; name: string; part: number | null };
}) {
  const t = dictionary(locale),
    router = useRouter();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="form-panel"
      onSubmit={async (e) => {
        e.preventDefault();
        const input = Object.fromEntries(new FormData(e.currentTarget));
        setBusy(true);
        setError('');
        try {
          const result = await updateProfile(input);
          if (result.error) setError(t[result.error]);
          else router.push(back);
        } catch {
          setError(t.genericError);
        } finally {
          setBusy(false);
        }
      }}
    >
      <fieldset disabled={busy}>
        <label className="field">
          {t.name} *<input name="name" required maxLength={100} defaultValue={profile.name} />
        </label>
        <label className="field">
          {t.phone} ({t.optional})
          <input name="phone" type="tel" maxLength={40} defaultValue={profile.phone} />
        </label>
        {ensemble && (
          <>
            <input type="hidden" name="ensemble" value={ensemble.id} />
            <strong>{ensemble.name}</strong>
          </>
        )}
        <MemberPart
          locale={locale}
          initial={profile.instrument}
          shared={!!ensemble}
          part={ensemble?.part}
        />
        <p className="hint">{ensemble ? t.sharedPart : t.instrumentHint}</p>
        {error && (
          <p className="alert" role="alert">
            {error}
          </p>
        )}
        <button className="button">{busy ? t.working : t.saveChanges}</button>
      </fieldset>
    </form>
  );
}
