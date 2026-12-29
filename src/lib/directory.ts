import { instruments, type Locale } from './i18n';
import type { Substitute } from './substitutes';

function normalize(value: string) {
  return value
    .toLowerCase()
    .replaceAll('å', 'aa')
    .replaceAll('æ', 'ae')
    .replaceAll('ø', 'oe')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function searchable(value: string) {
  const full = normalize(value);
  return full + ' ' + full.replace(/aa|ae/g, 'a').replaceAll('oe', 'o');
}

export function directoryGroups(
  substitutes: Substitute[],
  locale: Locale,
  preferred?: string | null,
) {
  return Object.entries(instruments)
    .map(([key, names]) => ({
      key,
      label: names[locale === 'da' ? 1 : 0],
      rows: substitutes
        .filter((s) => s.instrument === key)
        .map((player) => ({ player, index: searchable([player.name, ...names].join(' ')) })),
    }))
    .filter((group) => group.rows.length)
    .sort(
      (a, b) =>
        Number(b.key === preferred) - Number(a.key === preferred) ||
        a.label.localeCompare(b.label, locale),
    );
}

export function searchDirectory(
  groups: ReturnType<typeof directoryGroups>,
  query: string,
  instrument: string,
) {
  const words = normalize(query).split(' ').filter(Boolean);
  return groups
    .filter((group) => !instrument || group.key === instrument)
    .map((group) => ({
      ...group,
      rows: group.rows.filter((row) => words.every((word) => row.index.includes(word))),
    }))
    .filter((group) => group.rows.length);
}
