/** Temps saisi à la main → centièmes : « 58.42 », « 58,4 », « 2:05.31 », « 2'05"31 » ; null sinon */
export function parseTimeInput(text: string): number | null {
  const value = text
    .trim()
    .replace(/['’′]/g, ":")
    .replace(/["”″,]/g, ".");
  const m = value.match(/^(?:(\d{1,2}):)?(\d{1,2})(?:\.(\d{1,2}))?$/);
  if (!m) return null;
  const seconds = Number(m[2]);
  if (m[1] && seconds > 59) return null;
  const total = (Number(m[1] ?? 0) * 60 + seconds) * 100 + Number((m[3] ?? "").padEnd(2, "0"));
  return total > 0 ? total : null;
}
