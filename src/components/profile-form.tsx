'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { dictionary, instruments, type Locale } from '@/lib/i18n';
import { updateProfile } from '@/app/substitute-actions';
export function ProfileForm({
  locale,
  profile,
  back,
}: {
  locale: Locale;
  profile: { name: string; phone: string; instrument: string };
  back: string;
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
          {t.instrument}
          <select name="instrument" defaultValue={profile.instrument}>
            <option value="">{t.chooseInstrument}</option>
            {Object.entries(instruments).map(([id, names]) => (
              <option key={id} value={id}>
                {names[locale === 'da' ? 1 : 0]}
              </option>
            ))}
          </select>
        </label>
        <p className="hint">{t.instrumentHint}</p>
        <label className="field">
          {t.phone} ({t.optional})
          <input name="phone" type="tel" maxLength={40} defaultValue={profile.phone} />
        </label>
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
