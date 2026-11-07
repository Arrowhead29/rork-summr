import { useContext, useEffect, useState } from 'react';
import { NavigationContext } from '@react-navigation/native';

/**
 * Counts the times a tab's screen comes back from another tab, so what it
 * shows can land again. Coming back from something laid over it (a bet's
 * sheet, Settings) doesn't count: the tab never changed. Outside a navigator
 * (in tests) it stays 0.
 */
export function useTabReturn(tab: string): number {
  const navigation = useContext(NavigationContext);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!navigation) return;
    let away = false;
    const offBlur = navigation.addListener('blur', () => {
      try {
        const tabs = navigation.getParent?.();
        const st = tabs?.getState?.();
        away = !!st && st.routes[st.index]?.name !== tab;
      } catch {
        away = false;
      }
    });
    const offFocus = navigation.addListener('focus', () => {
      if (away) setN(k => k + 1);
      away = false;
    });
    return () => {
      offBlur();
      offFocus();
    };
  }, [navigation, tab]);
  return n;
}
