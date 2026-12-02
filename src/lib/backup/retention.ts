/** Which backups to keep. Pure, so it is tested. Names look like maziwa-20261201T020000Z.dump.enc (UTC). */
export const BACKUP_RE = /^maziwa-(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z\.dump\.enc$/;

export const backupName = (d: Date) => `maziwa-${d.toISOString().replace(/[-:]/g, "").slice(0, 15)}Z.dump.enc`;

export function parseBackupName(name: string): Date | null {
  const m = BACKUP_RE.exec(name);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]));
  return Number.isNaN(d.getTime()) ? null : d;
}

const DAY = 86_400_000;
const isoWeek = (d: Date) => {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const y = t.getUTCFullYear();
  return `${y}-W${Math.ceil(((t.getTime() - Date.UTC(y, 0, 1)) / DAY + 1) / 7)}`;
};

export const RETENTION = { hours: 24, days: 14, weeks: 8, months: 12 };

/**
 * Keep everything from the last 24 hours, then the newest backup of each day for 14 days, of each week for 8 weeks and of each
 * month for 12 months. Files whose names are not backups are never listed here, so they can never be deleted.
 * The newest backup is always kept, whatever its age.
 */
export function selectKeep(names: string[], now: Date, r = RETENTION): Set<string> {
  const items = names
    .map((name) => ({ name, at: parseBackupName(name) }))
    .filter((x): x is { name: string; at: Date } => x.at !== null)
    .sort((a, b) => b.at.getTime() - a.at.getTime());
  const keep = new Set<string>();
  if (items[0]) keep.add(items[0].name);
  const seen = { day: new Set<string>(), week: new Set<string>(), month: new Set<string>() };
  for (const { name, at } of items) {
    const age = now.getTime() - at.getTime();
    if (age < 0) continue; // a name from the future is not trusted to push real backups out
    if (age <= r.hours * 3_600_000) keep.add(name);
    const day = at.toISOString().slice(0, 10);
    if (age <= r.days * DAY && !seen.day.has(day)) (seen.day.add(day), keep.add(name));
    const week = isoWeek(at);
    if (age <= r.weeks * 7 * DAY && !seen.week.has(week)) (seen.week.add(week), keep.add(name));
    const month = day.slice(0, 7);
    if (age <= r.months * 31 * DAY && !seen.month.has(month)) (seen.month.add(month), keep.add(name));
  }
  return keep;
}

export const toDelete = (names: string[], now: Date, r = RETENTION) => {
  const keep = selectKeep(names, now, r);
  return names.filter((n) => parseBackupName(n) && !keep.has(n));
};
