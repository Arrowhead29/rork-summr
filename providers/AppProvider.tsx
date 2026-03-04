import { useEffect, useState, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import createContextHook from '@nkzw/create-context-hook';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AppSettings, DEFAULT_SETTINGS, Bet } from '@/types/bet';
import { calculateProfit, generateId } from '@/utils/calculations';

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
      return stored ? JSON.parse(stored) as AppSettings : DEFAULT_SETTINGS;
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
      queryClient.invalidateQueries({ queryKey: ['settings'] });
    },
  });

  const saveBetsMutation = useMutation({
    mutationFn: async (newBets: Bet[]) => {
      await AsyncStorage.setItem(BETS_KEY, JSON.stringify(newBets));
      return newBets;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bets'] });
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

  const exportData = useCallback(() => {
    return JSON.stringify({ bets, settings, exportedAt: new Date().toISOString() }, null, 2);
  }, [bets, settings]);

  return {
    settings,
    updateSettings,
    bets,
    addBet,
    updateBet,
    deleteBet,
    isPro,
    canAddBet,
    betCount: bets.length,
    freeBetLimit: FREE_BET_LIMIT,
    isLoading: settingsQuery.isLoading || betsQuery.isLoading,
    exportData,
  };
});
