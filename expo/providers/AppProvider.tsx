import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import createContextHook from '@nkzw/create-context-hook';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AppSettings, DEFAULT_SETTINGS, Bet, BetDraft, BetResult, ParlayLeg, Promo } from '@/types/bet';
import { normalizeCustomLeagues } from '@/constants/sports';
import { calculateProfit, calculateToWin, generateId } from '@/utils/calculations';
import { parseCSV, convertParsedBetsToFull } from '@/utils/csvImport';
import { restoredSettings } from '@/utils/backupRules';

const SETTINGS_KEY = '@summr_settings';
const BETS_KEY = '@summr_bets';
const PROMOS_KEY = '@summr_promos';
const FREE_BET_LIMIT = 50;

function migrateBet(raw: Record<string, unknown>): Bet {
  const now = new Date().toISOString();

  const amount: number =
    typeof raw.amount === 'number' ? raw.amount :
    typeof raw.stakeAmount === 'number' ? raw.stakeAmount :
    typeof raw.amount === 'string' ? parseFloat(raw.amount as string) :
    typeof raw.stakeAmount === 'string' ? parseFloat(raw.stakeAmount as string) : 0;

  const statusRaw = typeof raw.status === 'string' ? raw.status :
                    typeof raw.result === 'string' ? raw.result : 'pending';
  let status: BetResult = 'pending';
  const s = statusRaw.toLowerCase();
  if (s === 'win' || s === 'won' || s === 'w') status = 'win';
  else if (s === 'loss' || s === 'lost' || s === 'lose' || s === 'l') status = 'loss';
  else if (s === 'push' || s === 'draw' || s === 'tie' || s === 'p') status = 'push';
  else if (s === 'pending' || s === 'open') status = 'pending';

  const date: string =
    typeof raw.date === 'string' ? raw.date :
    typeof raw.placedAt === 'string' ? raw.placedAt : now;

  const toWinRaw: number =
    typeof raw.toWin === 'number' ? raw.toWin :
    typeof raw.toWin === 'string' ? parseFloat(raw.toWin as string) : 0;
  const odds = typeof raw.odds === 'string' ? raw.odds :
               typeof raw.odds === 'number' ? String(raw.odds) : '';
  const toWin = toWinRaw > 0 ? toWinRaw : calculateToWin(odds, amount);

  const rawLegs = Array.isArray(raw.parlayLegs) ? raw.parlayLegs : null;
  // A parlay is a bet with two or more legs — the same rule the Add sheet
  // uses — so an imported bet ends up in exactly the shape an entered one has.
  const parlayLegs: ParlayLeg[] | null = rawLegs && rawLegs.length > 1
    ? rawLegs.map((leg: unknown) => {
        const l = leg as Record<string, unknown>;
        const legStatusRaw = typeof l.status === 'string' ? l.status.toLowerCase() : '';
        let legStatus: BetResult = 'pending';
        if (legStatusRaw === 'won' || legStatusRaw === 'win') legStatus = 'win';
        else if (legStatusRaw === 'lost' || legStatusRaw === 'loss' || legStatusRaw === 'lose') legStatus = 'loss';
        else if (legStatusRaw === 'push') legStatus = 'push';
        return {
          id: typeof l.id === 'string' ? l.id : generateId(),
          team: typeof l.team === 'string' ? l.team : '',
          betType: typeof l.betType === 'string' ? l.betType : '',
          status: legStatus,
        };
      })
    : null;

  const bet: Bet = {
    id: typeof raw.id === 'string' ? raw.id : generateId(),
    sport: typeof raw.sport === 'string' ? raw.sport : '',
    league: typeof raw.league === 'string' && raw.league ? raw.league : null,
    team: typeof raw.team === 'string' && raw.team ? raw.team : null,
    player: typeof raw.player === 'string' && raw.player ? raw.player : null,
    betType: typeof raw.betType === 'string' && raw.betType ? raw.betType : 'Other',
    odds,
    amount,
    toWin,
    status,
    sportsbook: typeof raw.sportsbook === 'string' && raw.sportsbook ? raw.sportsbook : null,
    isFreeBet: typeof raw.isFreeBet === 'boolean' ? raw.isFreeBet : false,
    // Bets saved before stakes could be part-free carry only the boolean, so
    // a fully free one backfills to its whole stake and everything else to 0.
    freeBetAmount: typeof raw.freeBetAmount === 'number' && isFinite(raw.freeBetAmount)
      ? Math.max(0, Math.min(raw.freeBetAmount, amount))
      : (raw.isFreeBet === true ? amount : 0),
    isParlay: parlayLegs !== null && parlayLegs.length > 1,
    parlayLegs,
    note: typeof raw.note === 'string' && raw.note ? raw.note : null,
    date,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : now,
    profit: 0,
  };

  bet.profit = calculateProfit(bet);
  return bet;
}

export const [AppProvider, useApp] = createContextHook(() => {
  const queryClient = useQueryClient();
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  /**
   * True once the stored settings are in `settings` — not merely loaded. The
   * query finishes one render before the effect below copies its data across,
   * and in that render `settings` is still the defaults — privacy mode reads
   * as off for a frame, and the amounts it hides flash up. Set in the same
   * effect as the copy, so the two land in the same render.
   */
  const [settingsHydrated, setSettingsHydrated] = useState(false);
  const [bets, setBets] = useState<Bet[]>([]);
  // The list as last set, for edits that come faster than a render (editBets).
  const betsRef = useRef<Bet[]>(bets);
  betsRef.current = bets;
  // Whether the saved bets have been read. Until they have, the list is empty
  // and nothing may be written over them (editBets).
  const betsLoadedRef = useRef(false);
  // editBets' edits, one after another.
  const editChain = useRef<Promise<void>>(Promise.resolve());
  const [promos, setPromos] = useState<Promo[]>([]);
  // The settings as last set, for a restore that keeps a purchase as it is.
  const settingsRef = useRef<AppSettings>(settings);
  settingsRef.current = settings;
  // A pending "open the add-bet sheet, started like this" request: dated a day
  // long-pressed in the calendar, or filled in from a promo. The sheet lives in
  // the tab layout while what asks for it lives inside a tab, or a sheet, so the
  // request travels through here rather than through props.
  const [addBetRequest, setAddBetRequest] = useState<BetDraft | null>(null);

  const requestAddBet = useCallback((draft: BetDraft) => {
    setAddBetRequest({ ...draft });
  }, []);

  const clearAddBetRequest = useCallback(() => {
    setAddBetRequest(null);
  }, []);

  const settingsQuery = useQuery({
    queryKey: ['settings'],
    queryFn: async () => {
      const stored = await AsyncStorage.getItem(SETTINGS_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as Record<string, unknown>;
        // App Lock was removed; a phone that had it on still has the flag
        // stored. Dropped here, it's gone for good at the next settings save.
        delete parsed.appLock;
        const merged = { ...DEFAULT_SETTINGS, ...parsed } as AppSettings;
        // Custom leagues were once stored as bare names; normalize whatever
        // shape is on disk into {name, sport} records before anything reads it.
        merged.customLeagues = normalizeCustomLeagues(parsed.customLeagues);
        merged.customSportsbooks = Array.isArray(parsed.customSportsbooks)
          ? (parsed.customSportsbooks as unknown[])
              .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
              .map(s => s.trim())
          : [];
        return merged;
      }
      return DEFAULT_SETTINGS;
    },
  });

  const promosQuery = useQuery({
    queryKey: ['promos'],
    queryFn: async () => {
      const stored = await AsyncStorage.getItem(PROMOS_KEY);
      if (!stored) return [];
      return JSON.parse(stored) as Promo[];
    },
  });

  const betsQuery = useQuery({
    queryKey: ['bets'],
    queryFn: async () => {
      const stored = await AsyncStorage.getItem(BETS_KEY);
      if (!stored) return [];
      const parsed = JSON.parse(stored) as Record<string, unknown>[];
      return parsed.map(raw => migrateBet(raw));
    },
  });

  useEffect(() => {
    if (settingsQuery.data) {
      setSettings(settingsQuery.data);
      setSettingsHydrated(true);
    }
  }, [settingsQuery.data]);

  useEffect(() => {
    // Unreadable settings fall back to the defaults rather than holding
    // everything that waits on them forever.
    if (settingsQuery.isError) setSettingsHydrated(true);
  }, [settingsQuery.isError]);

  useEffect(() => {
    if (betsQuery.data) {
      setBets(betsQuery.data);
      betsRef.current = betsQuery.data;
      betsLoadedRef.current = true;
    }
  }, [betsQuery.data]);

  useEffect(() => {
    if (promosQuery.data) {
      setPromos(promosQuery.data);
    }
  }, [promosQuery.data]);

  const saveSettingsMutation = useMutation({
    mutationFn: async (newSettings: AppSettings) => {
      await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(newSettings));
      return newSettings;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['settings'] });
    },
  });

  const savePromosMutation = useMutation({
    mutationFn: async (newPromos: Promo[]) => {
      await AsyncStorage.setItem(PROMOS_KEY, JSON.stringify(newPromos));
      return newPromos;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['promos'] });
    },
  });

  const saveBetsMutation = useMutation({
    mutationFn: async (newBets: Bet[]) => {
      await AsyncStorage.setItem(BETS_KEY, JSON.stringify(newBets));
      return newBets;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['bets'] });
    },
  });

  const updateSettings = useCallback((partial: Partial<AppSettings>) => {
    const updated = { ...settings, ...partial };
    setSettings(updated);
    saveSettingsMutation.mutate(updated);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings]);

  const isPro = settings.hasLifetimeUnlock || settings.subscriptionActive;
  const canAddBet = isPro || bets.length < FREE_BET_LIMIT;

  const addBet = useCallback((betData: Omit<Bet, 'id' | 'profit' | 'createdAt' | 'updatedAt'>) => {
    const now = new Date().toISOString();
    const profit = calculateProfit(betData);
    const newBet: Bet = {
      ...betData,
      id: generateId(),
      profit,
      createdAt: now,
      updatedAt: now,
    };
    const updated = [newBet, ...bets];
    setBets(updated);
    saveBetsMutation.mutate(updated);
    return newBet;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bets]);

  const updateBet = useCallback((id: string, betData: Partial<Bet>) => {
    const updated = bets.map(b => {
      if (b.id !== id) return b;
      const merged = { ...b, ...betData, updatedAt: new Date().toISOString() };
      merged.profit = calculateProfit(merged);
      return merged;
    });
    setBets(updated);
    saveBetsMutation.mutate(updated);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bets]);

  // The bet deleted last, and where it was, for a few seconds: an Undo puts it back.
  const [lastDeleted, setLastDeleted] = useState<{ bet: Bet; index: number; at: number } | null>(null);

  const deleteBet = useCallback((id: string) => {
    const index = bets.findIndex(b => b.id === id);
    if (index < 0) return;
    const updated = bets.filter(b => b.id !== id);
    setBets(updated);
    saveBetsMutation.mutate(updated);
    setLastDeleted({ bet: bets[index], index, at: Date.now() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bets]);

  /** The bet deleted last, back where it was in the list. */
  const undoDelete = useCallback(() => {
    if (!lastDeleted) return;
    const { bet, index } = lastDeleted;
    setLastDeleted(null);
    if (bets.some(b => b.id === bet.id)) return;
    const at = Math.min(Math.max(index, 0), bets.length);
    const updated = [...bets.slice(0, at), bet, ...bets.slice(at)];
    setBets(updated);
    saveBetsMutation.mutate(updated);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bets, lastDeleted]);

  const dismissDeleted = useCallback(() => setLastDeleted(null), []);

  const deleteAllBets = useCallback(() => {
    setBets([]);
    saveBetsMutation.mutate([]);
    setLastDeleted(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addPromo = useCallback((promoData: Omit<Promo, 'id' | 'createdAt' | 'updatedAt'>) => {
    const now = new Date().toISOString();
    const newPromo: Promo = { ...promoData, id: generateId(), createdAt: now, updatedAt: now };
    const updated = [newPromo, ...promos];
    setPromos(updated);
    savePromosMutation.mutate(updated);
    return newPromo;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promos]);

  const updatePromo = useCallback((id: string, promoData: Partial<Promo>) => {
    const updated = promos.map(p =>
      p.id !== id ? p : { ...p, ...promoData, updatedAt: new Date().toISOString() }
    );
    setPromos(updated);
    savePromosMutation.mutate(updated);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promos]);

  const deletePromo = useCallback((id: string) => {
    const updated = promos.filter(p => p.id !== id);
    setPromos(updated);
    savePromosMutation.mutate(updated);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promos]);

  /**
   * Removes several promos in one write. Calling deletePromo in a loop would
   * not work: each call filters the same snapshot of the list, so only the
   * last one would survive.
   */
  const deletePromos = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    const drop = new Set(ids);
    const updated = promos.filter(p => !drop.has(p.id));
    setPromos(updated);
    savePromosMutation.mutate(updated);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promos]);

  const reorderPromos = useCallback((newPromos: Promo[]) => {
    setPromos(newPromos);
    savePromosMutation.mutate(newPromos);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * Many bets edited in one write: `edit` gets the list as it stands and
   * returns it changed. Reformat Old Bets' — only how things are written
   * changes, so profit and dates are left as they were.
   *
   * Edits run one at a time. Each is saved before it's shown, so one that
   * fails to save has changed nothing, anywhere. It never writes over bets
   * that weren't read — an empty list saved would lose them all — nor adds or
   * drops a bet, and an edit that changes nothing isn't written at all.
   */
  const editBets = useCallback((edit: (current: Bet[]) => Bet[]): Promise<void> => {
    const run = editChain.current.then(async () => {
      if (!betsLoadedRef.current) throw new Error('Bets have not been read');
      const current = betsRef.current;
      const updated = edit(current);
      if (updated.length !== current.length) throw new Error('An edit may not add or remove bets');
      if (updated.every((b, i) => b === current[i])) return;
      await AsyncStorage.setItem(BETS_KEY, JSON.stringify(updated));
      betsRef.current = updated;
      setBets(updated);
      void queryClient.invalidateQueries({ queryKey: ['bets'] });
    });
    editChain.current = run.catch(() => undefined);
    return run;
  }, [queryClient]);

  /**
   * Everything replaced with a backup's: its bets, promos and settings. A
   * purchase, and having been set up, stay as they are on this phone — a
   * backup brings back data, not a purchase. Runs in turn with editBets'
   * edits, and like them is saved before it's shown.
   */
  const restoreData = useCallback((data: { bets: unknown[]; promos: unknown[]; settings: Record<string, unknown> | null }): Promise<void> => {
    const run = editChain.current.then(async () => {
      const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
      const restoredBets = data.bets.filter(isObject).map(raw => migrateBet(raw));
      const restoredPromos = data.promos.filter(isObject) as unknown as Promo[];
      // What's kept (a purchase, having been set up) is read from storage, not
      // the screen: settings still loading would read as the defaults.
      let current = settingsRef.current as unknown as Record<string, unknown>;
      try {
        const saved: unknown = JSON.parse((await AsyncStorage.getItem(SETTINGS_KEY)) ?? 'null');
        if (isObject(saved)) current = { ...DEFAULT_SETTINGS, ...saved };
      } catch {
        // Unreadable: the settings as they are on screen.
      }
      const nextSettings = restoredSettings(data.settings, current);
      await AsyncStorage.multiSet([
        [BETS_KEY, JSON.stringify(restoredBets)],
        [PROMOS_KEY, JSON.stringify(restoredPromos)],
        [SETTINGS_KEY, JSON.stringify(nextSettings)],
      ]);
      betsRef.current = restoredBets;
      betsLoadedRef.current = true;
      setBets(restoredBets);
      setPromos(restoredPromos);
      // A bet deleted before isn't one to put back into the backup's.
      setLastDeleted(null);
      // Settings are read back through their query, which tidies old shapes.
      void queryClient.invalidateQueries({ queryKey: ['settings'] });
      void queryClient.invalidateQueries({ queryKey: ['bets'] });
      void queryClient.invalidateQueries({ queryKey: ['promos'] });
    });
    editChain.current = run.catch(() => undefined);
    return run;
  }, [queryClient]);

  const reorderBets = useCallback((newBets: Bet[]) => {
    setBets(newBets);
    saveBetsMutation.mutate(newBets);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const exportData = useCallback(() => {
    return JSON.stringify({ bets, settings, exportedAt: new Date().toISOString() }, null, 2);
  }, [bets, settings]);

  const importCSV = useCallback((csvText: string): { imported: number; errors: string[] } => {
    const result = parseCSV(csvText);
    if (result.bets.length === 0) {
      return { imported: 0, errors: result.errors.length > 0 ? result.errors : ['No valid bets found in CSV'] };
    }
    const newBets = convertParsedBetsToFull(result.bets);
    const updated = [...newBets, ...bets];
    setBets(updated);
    saveBetsMutation.mutate(updated);
    return { imported: newBets.length, errors: result.errors };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bets]);

  const importJSON = useCallback((jsonText: string): { imported: number; errors: string[] } => {
    try {
      const parsed = JSON.parse(jsonText);
      const rawBets: unknown[] = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.bets) ? parsed.bets : []);

      if (rawBets.length === 0) {
        return { imported: 0, errors: ['Invalid JSON format: expected array of bets or { bets: [...] }'] };
      }

      const errors: string[] = [];
      const mappedBets: Bet[] = [];

      rawBets.forEach((raw: unknown, idx: number) => {
        const b = raw as Record<string, unknown>;

        const amount =
          typeof b.amount === 'number' ? b.amount :
          typeof b.stakeAmount === 'number' ? b.stakeAmount :
          typeof b.amount === 'string' ? parseFloat(b.amount as string) :
          typeof b.stakeAmount === 'string' ? parseFloat(b.stakeAmount as string) : NaN;

        const sport = typeof b.sport === 'string' ? b.sport : '';
        const odds = typeof b.odds === 'string' ? b.odds :
                     typeof b.odds === 'number' ? String(b.odds) : '';

        if (!sport || !odds || isNaN(amount) || amount <= 0) {
          errors.push(`Item ${idx + 1}: missing required fields (sport, odds, amount)`);
          return;
        }

        try {
          mappedBets.push(migrateBet(b));
        } catch {
          errors.push(`Item ${idx + 1}: failed to parse bet`);
        }
      });

      if (mappedBets.length === 0) {
        return { imported: 0, errors: errors.length > 0 ? errors : ['No valid bets found in JSON'] };
      }

      const updated = [...mappedBets, ...bets];
      setBets(updated);
      saveBetsMutation.mutate(updated);
      return { imported: mappedBets.length, errors };
    } catch (e) {
      console.error('[importJSON] parse error', e);
      return { imported: 0, errors: ['Failed to parse JSON'] };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bets]);

  return useMemo(() => ({
    promos,
    addPromo,
    updatePromo,
    deletePromo,
    deletePromos,
    settings,
    updateSettings,
    bets,
    addBet,
    updateBet,
    deleteBet,
    deleteAllBets,
    editBets,
    restoreData,
    isPro,
    canAddBet,
    betCount: bets.length,
    freeBetLimit: FREE_BET_LIMIT,
    isLoading: settingsQuery.isLoading || betsQuery.isLoading || promosQuery.isLoading,
    // Exposed separately so screens that render persisted settings (e.g. privacy
    // mode) can hold off until the stored value is in, instead of briefly
    // rendering the DEFAULT_SETTINGS fallback.
    settingsLoading: !settingsHydrated,
    exportData,
    importCSV,
    importJSON,
    reorderBets,
    reorderPromos,
    addBetRequest,
    requestAddBet,
    clearAddBetRequest,
    lastDeleted,
    undoDelete,
    dismissDeleted,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [settings, bets, promos, isPro, canAddBet, settingsQuery.isLoading, betsQuery.isLoading, promosQuery.isLoading, addBetRequest, settingsHydrated, lastDeleted]);
});
