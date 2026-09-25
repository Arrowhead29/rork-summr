/**
 * The rules for Summr's backups, apart from the files themselves so they're
 * unit tested: what a backup's file is called, which ones are kept, what a
 * restore takes from one, and when to ask for a copy to be saved off the
 * phone.
 *
 * Pure — no storage, no files.
 */

/** Why a backup was saved: once a day, by hand, or just before a big change. */
export type BackupReason = 'daily' | 'manual' | 'reformat' | 'tag' | 'import' | 'deleteAll' | 'restore';

export const REASONS: readonly BackupReason[] = ['daily', 'manual', 'reformat', 'tag', 'import', 'deleteAll', 'restore'];

export const REASON_LABELS: Record<BackupReason, string> = {
  daily: 'Daily backup',
  manual: 'Saved by you',
  reformat: 'Before Reformat Bets',
  tag: 'Before Tag Bets',
  import: 'Before Import',
  deleteAll: 'Before Delete All',
  restore: 'Before Restore',
};

/** How many daily backups are kept. */
export const KEEP_DAILY = 7;
/** How many of the rest — saved by hand, or before a big change — are kept. */
export const KEEP_OTHER = 5;

/** A backup on the phone, as its file name tells it. */
export interface BackupEntry {
  name: string;
  reason: BackupReason;
  createdAt: string;
  bets: number;
}

/** What's in a backup: everything Summr keeps. */
export interface BackupData {
  app: 'Summr';
  kind: 'backup';
  version: 1;
  reason: BackupReason;
  createdAt: string;
  bets: unknown[];
  promos: unknown[];
  settings: Record<string, unknown> | null;
}

const NAME_RE = /^summr-backup_([a-zA-Z]+)_(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z)_(\d+)\.json$/;

/** A backup's file name: why, when, and how many bets — so listing them needs no file read. */
export function backupName(reason: BackupReason, createdAt: Date, bets: number): string {
  const stamp = createdAt.toISOString().replace(/:/g, '-').replace('.', '-');
  return `summr-backup_${reason}_${stamp}_${bets}.json`;
}

export function parseBackupName(name: string): BackupEntry | null {
  const m = NAME_RE.exec(name);
  if (!m || !REASONS.includes(m[1] as BackupReason)) return null;
  const iso = m[2].replace(/T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z$/, 'T$1:$2:$3.$4Z');
  if (isNaN(new Date(iso).getTime())) return null;
  return { name, reason: m[1] as BackupReason, createdAt: iso, bets: Number(m[3]) };
}

/** Newest first. */
export function sortBackups(entries: readonly BackupEntry[]): BackupEntry[] {
  return [...entries].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.name.localeCompare(a.name));
}

/** The backups to delete: all but the newest KEEP_DAILY daily ones, and all but the newest KEEP_OTHER of the rest. */
export function backupsToPrune(entries: readonly BackupEntry[]): BackupEntry[] {
  const sorted = sortBackups(entries);
  const daily = sorted.filter(e => e.reason === 'daily');
  const other = sorted.filter(e => e.reason !== 'daily');
  return [...daily.slice(KEEP_DAILY), ...other.slice(KEEP_OTHER)];
}

export function makeBackupData(
  reason: BackupReason,
  createdAt: string,
  bets: unknown[],
  promos: unknown[],
  settings: Record<string, unknown> | null,
): BackupData {
  return { app: 'Summr', kind: 'backup', version: 1, reason, createdAt, bets, promos, settings };
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** A file's contents, if they're a Summr backup — one saved here, or exported and brought back. */
export function readBackupData(text: string): BackupData | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(parsed) || parsed.app !== 'Summr' || parsed.kind !== 'backup' || !Array.isArray(parsed.bets)) return null;
  const reason = REASONS.includes(parsed.reason as BackupReason) ? (parsed.reason as BackupReason) : 'manual';
  return {
    app: 'Summr',
    kind: 'backup',
    version: 1,
    reason,
    createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : '',
    bets: parsed.bets.filter(isObject),
    promos: Array.isArray(parsed.promos) ? parsed.promos.filter(isObject) : [],
    settings: isObject(parsed.settings) ? parsed.settings : null,
  };
}

/**
 * Settings that stay as they are on this phone through a restore: a purchase,
 * and having been set up. A backup brings back data, not a purchase.
 */
export const KEPT_SETTINGS = ['hasLifetimeUnlock', 'subscriptionActive', 'onboardingComplete'] as const;

/** The settings after a restore: the backup's, over what's here, but for the kept ones. */
export function restoredSettings(fromBackup: Record<string, unknown> | null, current: Record<string, unknown>): Record<string, unknown> {
  if (!fromBackup) return current;
  const out: Record<string, unknown> = { ...current, ...fromBackup };
  KEPT_SETTINGS.forEach(k => { out[k] = current[k]; });
  delete out.appLock;
  return out;
}

/**
 * A short fingerprint of what's stored, to tell whether anything's changed
 * since the last backup: FNV-1a over each part, with its length.
 */
export function fingerprint(...parts: (string | null | undefined)[]): string {
  let hash = 0x811c9dc5;
  let length = 0;
  const separator = String.fromCharCode(31);
  parts.forEach(part => {
    const s = `${part ?? ''}${separator}`;
    length += s.length;
    for (let i = 0; i < s.length; i++) {
      hash ^= s.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
  });
  return `${hash.toString(16)}-${length}`;
}

/** How often the app asks for a copy to be saved off the phone. */
export const REMIND_EVERY_DAYS = 28;
/** Not until there's a history worth keeping. */
export const REMIND_MIN_BETS = 20;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Whether to ask for a copy to be saved off the phone: there are enough bets
 * to lose, and it's been a while since one was — or since the user said not
 * now.
 */
export function exportReminderDue(now: Date, betCount: number, lastExport: string | null, snoozedAt: string | null): boolean {
  if (betCount < REMIND_MIN_BETS) return false;
  const times = [lastExport, snoozedAt]
    .map(t => (t ? new Date(t).getTime() : NaN))
    .filter(t => Number.isFinite(t));
  if (times.length === 0) return true;
  return now.getTime() - Math.max(...times) >= REMIND_EVERY_DAYS * DAY_MS;
}

/** A day as the phone's calendar has it, to tell one day's backup from the next. */
export function localDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** When a backup was saved, the way a person says it: "Today, 9:14 AM", "Yesterday, 9:14 AM", "Sep 22, 9:14 AM". */
export function backupWhen(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (localDay(d) === localDay(now)) return `Today, ${time}`;
  if (localDay(d) === localDay(yesterday)) return `Yesterday, ${time}`;
  const sameYear = d.getFullYear() === now.getFullYear();
  const day = d.toLocaleDateString('en-US', sameYear ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' });
  return `${day}, ${time}`;
}
