'use client';
import { useState } from 'react';
import { dictionary, instruments, type Locale } from '@/lib/i18n';

export function MemberPart({
  locale,
  initial,
  part,
  shared,
}: {
  locale: Locale;
  initial: string;
  part?: number | null;
  shared: boolean;
}) {
  const t = dictionary(locale);
  const [instrument, setInstrument] = useState(initial);
  return (
    <div className="member-part">
      <label className="field">
        {t.instrument}
        <select
          name="instrument"
          value={instrument}
          onChange={(event) => setInstrument(event.target.value)}
        >
          <option value="">{t.chooseInstrument}</option>
          {Object.entries(instruments).map(([id, names]) => (
            <option key={id} value={id}>
              {names[locale === 'da' ? 1 : 0]}
            </option>
          ))}
        </select>
      </label>
      {shared && (
        <label className="field">
          {t.partNumber}
          <input
            key={instrument}
            name="part_number"
            type="number"
            inputMode="numeric"
            min={1}
            max={99}
            step={1}
            disabled={!instrument}
            placeholder="–"
            defaultValue={initial === instrument ? (part ?? '') : ''}
          />
        </label>
      )}
    </div>
  );
}
