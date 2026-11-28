/** Date du jour en France (les compétitions FFN sont datées à l'heure de Paris) */
export function todayInParis(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(now);
}

/** Combine "2026-11-27" et "10:44" en instant UTC, heure de Paris */
export function parisDateTime(date: string | null, time: string | null): Date | null {
  if (!date) return null;
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = (time ?? "00:00").split(":").map(Number);
  if (!y || !m || !d) return null;
  // Décalage de Paris à cette date (heure d'été / d'hiver)
  const guess = new Date(Date.UTC(y, m - 1, d, hh ?? 0, mm ?? 0));
  const parisAsUtc = new Date(guess.toLocaleString("en-US", { timeZone: "Europe/Paris" }));
  const utcAsUtc = new Date(guess.toLocaleString("en-US", { timeZone: "UTC" }));
  return new Date(guess.getTime() - (parisAsUtc.getTime() - utcAsUtc.getTime()));
}

/** "2026-11-28" + 7 → "2026-12-05" */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
