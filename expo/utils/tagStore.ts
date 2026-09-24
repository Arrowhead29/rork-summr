/**
 * What Tag Bets remembers between visits: the last search, so a weekly
 * tagging is a tap; the bets left out of a tag, so they aren't ticked again;
 * and each tagging done, so it can be taken back.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FieldChange } from '@/utils/reformat';
import { EMPTY_SEARCH, TagSearch } from '@/utils/tagging';

const LOG_KEY = '@summr_tag_log';
const SEARCH_KEY = '@summr_tag_search';
const SKIPPED_KEY = '@summr_tag_skipped';

/** One tagging: the note added, the changes it made, and when. */
export interface TagBatch {
  at: string;
  tag: string;
  changes: FieldChange[];
}

async function readJSON(key: string): Promise<unknown> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every(s => typeof s === 'string');

export async function loadTagLog(): Promise<TagBatch[]> {
  const v = await readJSON(LOG_KEY);
  const ok = Array.isArray(v) && v.every(b => !!b && typeof b === 'object'
    && typeof (b as TagBatch).tag === 'string' && Array.isArray((b as TagBatch).changes));
  return ok ? (v as TagBatch[]) : [];
}

export async function saveTagLog(log: readonly TagBatch[]): Promise<void> {
  await AsyncStorage.setItem(LOG_KEY, JSON.stringify(log));
}

/** The last search, with anything missing or mangled left at its default. */
export async function loadTagSearch(): Promise<TagSearch> {
  const v = await readJSON(SEARCH_KEY);
  if (!v || typeof v !== 'object') return EMPTY_SEARCH;
  const s = v as Partial<Record<keyof TagSearch, unknown>>;
  return {
    tag: typeof s.tag === 'string' ? s.tag : EMPTY_SEARCH.tag,
    // Never carried over: replacing notes is chosen afresh each time.
    replace: false,
    legs: Array.isArray(s.legs) && s.legs.every(n => typeof n === 'number') ? (s.legs as number[]) : EMPTY_SEARCH.legs,
    leagues: isStrings(s.leagues) ? s.leagues : EMPTY_SEARCH.leagues,
    mentions: isStrings(s.mentions) ? s.mentions : EMPTY_SEARCH.mentions,
    sameGame: typeof s.sameGame === 'boolean' ? s.sameGame : EMPTY_SEARCH.sameGame,
  };
}

export async function saveTagSearch(search: TagSearch): Promise<void> {
  await AsyncStorage.setItem(SEARCH_KEY, JSON.stringify({ ...search, replace: false }));
}

/** The key a tag's left-out bets are kept under: the same tag however it's cased. */
export const skipKey = (tag: string) => tag.trim().toLowerCase();

/** Bets left out of each tag — unticked when it was added — by skipKey. */
export async function loadTagSkipped(): Promise<Record<string, string[]>> {
  const v = await readJSON(SKIPPED_KEY);
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: Record<string, string[]> = {};
  Object.entries(v as Record<string, unknown>).forEach(([k, ids]) => { if (isStrings(ids)) out[k] = ids; });
  return out;
}

export async function saveTagSkipped(skipped: Record<string, string[]>): Promise<void> {
  await AsyncStorage.setItem(SKIPPED_KEY, JSON.stringify(skipped));
}
