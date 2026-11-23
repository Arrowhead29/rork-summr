import { RefObject, useContext, useEffect, useState } from 'react';
import { NavigationContext, NavigationProp, ParamListBase } from 'expo-router/react-navigation';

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

/** Anything that can be sent back to its top: a ScrollView does. */
interface Scrolls {
  scrollTo: (to: { y: number; animated?: boolean }) => void;
}

/**
 * A tap on the tab that's already showing takes its screen back to the top,
 * as tab bars do. Only for the screen in front, and only the first one in its
 * tab. Outside a navigator (in tests) it does nothing.
 */
export function useTabTop(scroll: RefObject<Scrolls | null>) {
  const navigation = useContext(NavigationContext);
  useEffect(() => {
    if (!navigation) return;
    let tabs: NavigationProp<ParamListBase> | undefined;
    try {
      tabs = navigation.getParent?.();
    } catch {
      return;
    }
    if (!tabs || tabs.getState?.().type !== 'tab') return;
    // The tab bar's own event, heard here only for this screen's tab.
    return tabs.addListener('tabPress' as never, () => {
      try {
        if (!navigation.isFocused() || navigation.getState().index !== 0) return;
      } catch {
        return;
      }
      scroll.current?.scrollTo({ y: 0, animated: true });
    });
  }, [navigation, scroll]);
}
