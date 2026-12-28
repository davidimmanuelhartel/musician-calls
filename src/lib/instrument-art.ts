import type { instruments } from './i18n';

// Closely related instruments share a family illustration.
export const artwork: Record<Exclude<keyof typeof instruments, 'other'>, string> = {
  harp: '/art/harp.svg',
  bass_guitar: '/art/bass-guitar.svg',
  cello: '/art/cello.svg',
  double_bass: '/art/double-bass.svg',
  oboe: '/art/oboe.svg',
  bassoon: '/art/bassoon.svg',
  horn: '/art/horn.svg',
  tuba: '/art/tuba.svg',
  euphonium: '/art/tuba.svg',
  tenor_horn: '/art/tuba.svg',
  baritone_horn: '/art/tuba.svg',
  cornet: '/art/cornet.svg',
  flugelhorn: '/art/flugelhorn.svg',
  trombone: '/art/trombone.svg',
  trumpet: '/art/trumpet.svg',
  violin: '/art/violin.svg',
  viola: '/art/violin.svg',
  saxophone: '/art/saxophone.svg',
  flute: '/art/flute.svg',
  guitar: '/art/guitar.svg',
  piano: '/art/keys.svg',
  clarinet: '/art/clarinet.svg',
  percussion: '/art/drum.svg',
  drums: '/art/drum.svg',
  bass_trombone: '/art/bass-trombone.svg',
};

export function instrumentArt(key: string) {
  return Object.hasOwn(artwork, key) ? artwork[key as keyof typeof artwork] : undefined;
}
