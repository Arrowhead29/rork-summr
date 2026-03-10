import { useEffect, useState, useCallback, useMemo } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import createContextHook from '@nkzw/create-context-hook';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AppSettings, DEFAULT_SETTINGS, Bet, BetResult, ParlayLeg } from '@/types/bet';
import { calculateProfit, generateId } from '@/utils/calculations';
import { parseCSV, convertParsedBetsToFull } from '@/utils/csvImport';

const SETTINGS_KEY = '@summr_settings';
const BETS_KEY = '@summr_bets';
const FREE_BET_LIMIT = 50;

export const [AppProvider, useApp] = createContextHook(() => {
  const queryClient = useQueryClient();
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [bets, setBets] = useState<Bet[]>([]);

  const settingsQuery = useQuery({
    queryKey: ['settings'],
    queryFn: async () => {
      const stored = await AsyncStorage.getItem(SETTINGS_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as Partial<AppSettings>;
        return { ...DEFAULT_SETTINGS, ...parsed } as AppSettings;
      }
      return DEFAULT_SETTINGS;
    },
  });

  const betsQuery = useQuery({
    queryKey: ['bets'],
    queryFn: async () => {
      const stored = await AsyncStorage.getItem(BETS_KEY);
      return stored ? JSON.parse(stored) as Bet[] : [];
    },
  });

  useEffect(() => {
    if (settingsQuery.data) {
      setSettings(settingsQuery.data);
    }
  }, [settingsQuery.data]);

  useEffect(() => {
    if (betsQuery.data) {
      setBets(betsQuery.data);
    }
  }, [betsQuery.data]);

  const saveSettingsMutation = useMutation({
    mutationFn: async (newSettings: AppSettings) => {
      await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(newSettings));
      return newSettings;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['settings'] });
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

  const deleteBet = useCallback((id: string) => {
    const updated = bets.filter(b => b.id !== id);
    setBets(updated);
    saveBetsMutation.mutate(updated);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bets]);

  const deleteAllBets = useCallback(() => {
    setBets([]);
    saveBetsMutation.mutate([]);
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
      const now = new Date().toISOString();
      const mappedBets: Bet[] = [];

      rawBets.forEach((raw: unknown, idx: number) => {
        const b = raw as Record<string, unknown>;

        const stakeAmount =
          typeof b.amount === 'number' ? b.amount :
          typeof b.stakeAmount === 'number' ? b.stakeAmount :
          typeof b.amount === 'string' ? parseFloat(b.amount) :
          typeof b.stakeAmount === 'string' ? parseFloat(b.stakeAmount as string) : NaN;

        const sport = typeof b.sport === 'string' ? b.sport : '';
        const odds = typeof b.odds === 'string' ? b.odds :
                     typeof b.odds === 'number' ? String(b.odds) : '';

        if (!sport || !odds || isNaN(stakeAmount) || stakeAmount <= 0) {
          errors.push(`Item ${idx + 1}: missing required fields (sport, odds, amount)`);
          return;
        }

        const statusRaw = typeof b.status === 'string' ? b.status.toLowerCase() : '';
        let result: BetResult = 'pending';
        if (statusRaw === 'won' || statusRaw === 'win' || statusRaw === 'w') result = 'win';
        else if (statusRaw === 'lost' || statusRaw === 'loss' || statusRaw === 'lose' || statusRaw === 'l') result = 'loss';
        else if (statusRaw === 'push' || statusRaw === 'draw' || statusRaw === 'tie' || statusRaw === 'p') result = 'push';

        const rawLegs = Array.isArray(b.parlayLegs) ? b.parlayLegs : null;
        const parlayLegs: ParlayLeg[] | null = rawLegs && rawLegs.length > 0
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

        const isParlay = parlayLegs !== null && parlayLegs.length > 0;

        const placedAt = typeof b.date === 'string' ? b.date :
                         typeof b.placedAt === 'string' ? b.placedAt : now;

        const isFreeBet = typeof b.isFreeBet === 'boolean' ? b.isFreeBet : false;

        const toWinFromData: number | null =
          typeof b.toWin === 'number' ? b.toWin :
          typeof b.toWin === 'string' ? parseFloat(b.toWin) : null;

        const betData: Omit<Bet, 'id' | 'profit' | 'createdAt' | 'updatedAt'> & { toWin?: number } = {
          sport,
          league: typeof b.league === 'string' && b.league ? b.league : null,
          team: typeof b.team === 'string' && b.team ? b.team : null,
          betType: typeof b.betType === 'string' && b.betType ? b.betType : 'Other',
          odds,
          stakeAmount,
          result,
          sportsbook: typeof b.sportsbook === 'string' && b.sportsbook ? b.sportsbook : null,
          isFreeBet,
          isParlay,
          parlayLegs,
          note: typeof b.note === 'string' && b.note ? b.note : null,
          placedAt,
          ...(toWinFromData !== null && !isNaN(toWinFromData) ? { toWin: toWinFromData } : {}),
        };

        let profit: number;
        if (toWinFromData !== null && !isNaN(toWinFromData)) {
          if (result === 'win') profit = toWinFromData;
          else if (result === 'loss') profit = isFreeBet ? 0 : -stakeAmount;
          else profit = 0;
        } else {
          profit = calculateProfit(betData);
        }

        mappedBets.push({
          ...betData,
          id: typeof b.id === 'string' ? b.id : generateId(),
          profit,
          createdAt: now,
          updatedAt: now,
        });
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
    settings,
    updateSettings,
    bets,
    addBet,
    updateBet,
    deleteBet,
    deleteAllBets,
    isPro,
    canAddBet,
    betCount: bets.length,
    freeBetLimit: FREE_BET_LIMIT,
    isLoading: settingsQuery.isLoading || betsQuery.isLoading,
    exportData,
    importCSV,
    importJSON,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [settings, bets, isPro, canAddBet, settingsQuery.isLoading, betsQuery.isLoading]);
});
