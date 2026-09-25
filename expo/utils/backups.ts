/**
 * Backups: a copy of everything Summr keeps — bets, promos, settings — saved
 * as a file on the phone once a day, and just before anything that changes a
 * lot at once (Reformat Bets, Tag Bets, an import, Delete All, a restore).
 *
 * They live in Summr's own storage, so they go if the app is deleted. A copy
 * saved off the phone — to Files, iCloud Drive, AirDrop — is what survives
 * that, and Import brings it back.
 *
 * Nothing here throws for a backup it couldn't make: it says so in the log and
 * returns null, and whatever was about to happen carries on or asks.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Sharing from 'expo-sharing';
import { Directory, File, Paths } from 'expo-file-system';
import {
  BackupData, BackupEntry, BackupReason, backupName, backupsToPrune, fingerprint, localDay, makeBackupData,
  parseBackupName, readBackupData, sortBackups,
} from '@/utils/backupRules';

const BETS_KEY = '@summr_bets';
const PROMOS_KEY = '@summr_promos';
const SETTINGS_KEY = '@summr_settings';
/** What was stored when the last backup was saved. */
const FINGERPRINT_KEY = '@summr_backup_fingerprint';
/** The day the daily backup was last looked at. */
const CHECKED_KEY = '@summr_backup_checked';
/** When a copy was last saved off the phone, and when the reminder was last put off. */
const REMINDER_KEY = '@summr_export_reminder';

function folder(): Directory {
  const dir = new Directory(Paths.document, 'backups');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

/** The backups on the phone, newest first. */
export function listBackups(): BackupEntry[] {
  try {
    const entries = folder().list()
      .filter((f): f is File => f instanceof File)
      .map(f => parseBackupName(f.name))
      .filter((e): e is BackupEntry => e !== null);
    return sortBackups(entries);
  } catch (e) {
    console.error('[Backup] could not list', e);
    return [];
  }
}

function parseStored<T>(raw: string | null, valid: (v: unknown) => boolean, empty: T): T {
  if (raw === null) return empty;
  const parsed: unknown = JSON.parse(raw);
  if (!valid(parsed)) throw new Error('Stored data is not in the shape expected');
  return parsed as T;
}

async function readStored(): Promise<{ bets: string | null; promos: string | null; settings: string | null }> {
  const pairs = await AsyncStorage.multiGet([BETS_KEY, PROMOS_KEY, SETTINGS_KEY]);
  const map = new Map(pairs);
  return { bets: map.get(BETS_KEY) ?? null, promos: map.get(PROMOS_KEY) ?? null, settings: map.get(SETTINGS_KEY) ?? null };
}

type Stored = Awaited<ReturnType<typeof readStored>>;

/** What's stored, as a backup's contents. Throws if it can't be read. */
function toData(raw: Stored, reason: BackupReason, now: Date): BackupData {
  const isObject = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v);
  const bets = parseStored<unknown[]>(raw.bets, Array.isArray, []);
  const promos = parseStored<unknown[]>(raw.promos, Array.isArray, []);
  const settings = parseStored<Record<string, unknown> | null>(raw.settings, isObject, null);
  return makeBackupData(reason, now.toISOString(), bets, promos, settings);
}

function prune(): void {
  backupsToPrune(listBackups()).forEach(e => {
    try {
      new File(folder(), e.name).delete();
    } catch (err) {
      console.error('[Backup] could not remove an old one', err);
    }
  });
}

/**
 * Saves a backup of what's stored now. With `onlyIfChanged`, not if nothing's
 * changed since the last one. Returns what was saved, or null.
 */
export async function createBackup(
  reason: BackupReason,
  options: { onlyIfChanged?: boolean; now?: Date } = {},
): Promise<BackupEntry | null> {
  try {
    const now = options.now ?? new Date();
    const raw = await readStored();
    // Told apart before anything's parsed: most days, nothing has changed.
    const print = fingerprint(raw.bets, raw.promos, raw.settings);
    if (options.onlyIfChanged && (await AsyncStorage.getItem(FINGERPRINT_KEY)) === print) return null;
    const data = toData(raw, reason, now);
    // A new phone with nothing on it yet has nothing to keep a day's copy of.
    if (reason === 'daily' && data.bets.length === 0 && data.promos.length === 0) return null;
    const name = backupName(reason, now, data.bets.length);
    const file = new File(folder(), name);
    file.create({ overwrite: true });
    file.write(JSON.stringify(data));
    await AsyncStorage.setItem(FINGERPRINT_KEY, print);
    prune();
    return parseBackupName(name);
  } catch (e) {
    console.error('[Backup] not saved', e);
    return null;
  }
}

/**
 * The daily backup: the first time the app's opened on a day, if anything's
 * changed since the last backup.
 */
export async function maybeDailyBackup(now = new Date()): Promise<BackupEntry | null> {
  try {
    const today = localDay(now);
    if ((await AsyncStorage.getItem(CHECKED_KEY)) === today) return null;
    await AsyncStorage.setItem(CHECKED_KEY, today);
    return await createBackup('daily', { onlyIfChanged: true, now });
  } catch (e) {
    console.error('[Backup] daily check failed', e);
    return null;
  }
}

/** A backup's contents, or null if it's gone or can't be read. */
export async function readBackup(name: string): Promise<BackupData | null> {
  try {
    const file = new File(folder(), name);
    if (!file.exists) return null;
    return readBackupData(await file.text());
  } catch (e) {
    console.error('[Backup] could not read', e);
    return null;
  }
}

export interface ReminderState {
  lastExport: string | null;
  snoozedAt: string | null;
}

export async function loadReminder(): Promise<ReminderState> {
  try {
    const raw = await AsyncStorage.getItem(REMINDER_KEY);
    const v: unknown = raw ? JSON.parse(raw) : null;
    const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
    return {
      lastExport: typeof o.lastExport === 'string' ? o.lastExport : null,
      snoozedAt: typeof o.snoozedAt === 'string' ? o.snoozedAt : null,
    };
  } catch {
    return { lastExport: null, snoozedAt: null };
  }
}

async function saveReminder(patch: Partial<ReminderState>): Promise<void> {
  const next = { ...(await loadReminder()), ...patch };
  await AsyncStorage.setItem(REMINDER_KEY, JSON.stringify(next));
}

export function markExported(now = new Date()): Promise<void> {
  return saveReminder({ lastExport: now.toISOString() });
}

export function snoozeReminder(now = new Date()): Promise<void> {
  return saveReminder({ snoozedAt: now.toISOString() });
}

/**
 * Saves a copy off the phone through the share sheet — a backup, or with none
 * named, everything as it is now — as a file Import can bring back. Returns
 * whether the share sheet opened; the phone doesn't say where it went.
 */
export async function exportBackup(name?: string, now = new Date()): Promise<boolean> {
  let contents: string;
  let day: string;
  if (name) {
    const entry = parseBackupName(name);
    const file = new File(folder(), name);
    if (!entry || !file.exists) throw new Error('That backup is gone');
    contents = await file.text();
    day = localDay(new Date(entry.createdAt));
  } else {
    contents = JSON.stringify(toData(await readStored(), 'manual', now));
    day = localDay(now);
  }
  const out = new File(Paths.cache, `summr-backup-${day}.json`);
  out.create({ overwrite: true, intermediates: true });
  out.write(contents);
  if (!(await Sharing.isAvailableAsync())) return false;
  await Sharing.shareAsync(out.uri, {
    mimeType: 'application/json',
    dialogTitle: 'Save a Copy of Your Bets',
    UTI: 'public.json',
  });
  await markExported(now);
  return true;
}
