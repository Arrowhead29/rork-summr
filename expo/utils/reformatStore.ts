/**
 * What Reformat Old Bets remembers between visits: the changes made, a batch
 * per question answered, so they can be taken back; and the ones skipped, so
 * they aren't asked again.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FieldChange, ReformatRule } from '@/utils/reformat';

const LOG_KEY = '@summr_reformat_log';
const SKIPPED_KEY = '@summr_reformat_skipped';

/** One question answered yes: the changes it made, and when. */
export interface ReformatBatch {
  at: string;
  rule: ReformatRule;
  title: string;
  changes: FieldChange[];
}

async function readJSON<T>(key: string, fallback: T, valid: (v: unknown) => boolean): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    return valid(parsed) ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

export function loadLog(): Promise<ReformatBatch[]> {
  return readJSON<ReformatBatch[]>(LOG_KEY, [], v =>
    Array.isArray(v) && v.every(b => !!b && typeof b === 'object' && Array.isArray((b as ReformatBatch).changes)));
}

export async function saveLog(log: readonly ReformatBatch[]): Promise<void> {
  await AsyncStorage.setItem(LOG_KEY, JSON.stringify(log));
}

export async function loadSkipped(): Promise<Set<string>> {
  const keys = await readJSON<string[]>(SKIPPED_KEY, [], v => Array.isArray(v) && v.every(k => typeof k === 'string'));
  return new Set(keys);
}

export async function saveSkipped(keys: ReadonlySet<string>): Promise<void> {
  await AsyncStorage.setItem(SKIPPED_KEY, JSON.stringify(Array.from(keys)));
}
