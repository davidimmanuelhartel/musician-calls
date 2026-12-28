// Treat three or four digits as HMM or HHMM, using the local rehearsal clock.
export function clockTime(raw: string) {
  const match = /^(\d{1,2})(?:[:.]?(\d{2}))?$/.exec(raw.trim());
  if (!match || Number(match[1]) > 23 || Number(match[2] ?? 0) > 59) return '';
  return match[1].padStart(2, '0') + ':' + (match[2] ?? '00');
}

export function shiftClock(raw: string, delta: number) {
  const time = clockTime(raw);
  if (!time) return '';
  const [hours, minutes] = time.split(':').map(Number);
  const next = hours * 60 + minutes + delta;
  if (next < 0 || next >= 1440) return '';
  return String(Math.floor(next / 60)).padStart(2, '0') + ':' + String(next % 60).padStart(2, '0');
}
