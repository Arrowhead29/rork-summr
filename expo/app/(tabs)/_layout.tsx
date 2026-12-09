import React, { useState, useEffect, useRef, useCallback } from 'react';
import { AppState } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Tabs, usePathname, useRouter } from 'expo-router';
import { LayoutDashboard, Ticket, Tag, BarChart2 } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/providers/ThemeProvider';
import { useApp } from '@/providers/AppProvider';
import AddBetSheet from '@/components/AddBetSheet';
import PromoSheet from '@/components/PromoSheet';
import { maybeDailyBackup } from '@/utils/backups';
import PremiumTabBar from '@/components/premium/PremiumTabBar';
import { useSideBars } from '@/components/premium/usePanes';
import * as QuickActions from '@/modules/quick-actions';

/** Pressing and holding the app's icon on the home screen: straight to a new bet, or to reading one off a slip. */
const QUICK_ACTIONS: QuickActions.QuickAction[] = [
  { id: 'add-bet', title: 'Add Bet', icon: 'symbol:plus.circle' },
  { id: 'scan-slip', title: 'Scan Slip', subtitle: 'From a screenshot', icon: 'symbol:doc.text.viewfinder' },
];

function TabLayoutInner() {
  const [showAddBet, setShowAddBet] = useState(false);
  const [showAddPromo, setShowAddPromo] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const { settings, isLoading, addBetRequest, clearAddBetRequest, requestAddBet } = useApp();
  const hasInitialized = useRef(false);
  const C = useColors();
  // The tabs go down the right-hand side on the Duo's cover screen and on the
  // open Duo held sideways, as Apple's own apps' do; along the bottom otherwise.
  const side = useSideBars();
  const insets = useSafeAreaInsets();

  // Long-pressing a day in the calendar asks for the add-bet sheet dated that
  // day, and a promo's Bet It for one filled in from the promo; the sheet
  // lives here, so open it when one arrives.
  useEffect(() => {
    if (addBetRequest) setShowAddBet(true);
  }, [addBetRequest]);

  // The home-screen quick actions. The callback stays the same function, so the
  // action that opened the app is only acted on once.
  useEffect(() => {
    void QuickActions.setItems(QUICK_ACTIONS).catch(() => undefined);
  }, []);
  const askRef = useRef(requestAddBet);
  askRef.current = requestAddBet;
  const onQuickAction = useCallback((action: QuickActions.QuickAction) => {
    if (action.id === 'add-bet') askRef.current({});
    else if (action.id === 'scan-slip') askRef.current({ scan: true });
  }, []);
  QuickActions.useQuickActionCallback(onQuickAction);

  const handleCloseAddBet = () => {
    setShowAddBet(false);
    clearAddBetRequest();
  };

  useEffect(() => {
    if (!isLoading && !hasInitialized.current) {
      hasInitialized.current = true;
      const target = settings.defaultTab;
      if (target && target !== 'dashboard') {
        router.replace(`/${target}` as never);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading]);

  // The daily backup: once the saved data's in, and each time the app comes
  // back to the front. It saves at most one a day, and only if anything's changed.
  useEffect(() => {
    if (isLoading) return;
    const first = setTimeout(() => { void maybeDailyBackup(); }, 1500);
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') void maybeDailyBackup();
    });
    return () => {
      clearTimeout(first);
      sub.remove();
    };
  }, [isLoading]);

  const handleFabPress = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (pathname.includes('promos')) {
      setShowAddPromo(true);
    } else {
      setShowAddBet(true);
    }
  };

  return (
    <>
      <Tabs
        tabBar={props => <PremiumTabBar {...props} onAdd={handleFabPress} addOpen={showAddBet || showAddPromo} />}
        screenOptions={{
          headerShown: false,
          tabBarPosition: side ? 'right' : 'bottom',
          // With nothing along the bottom, the screens stop short of the home
          // indicator themselves, as they did over the bar.
          sceneStyle: side ? { paddingBottom: insets.bottom, backgroundColor: C.background } : undefined,
          tabBarActiveTintColor: C.tabActive,
          tabBarInactiveTintColor: C.tabInactive,
          tabBarLabelStyle: {
            fontSize: 11,
            fontWeight: '600' as const,
          },
        }}
      >
        <Tabs.Screen
          name="(dashboard)"
          options={{
            title: 'Dashboard',
            tabBarIcon: ({ color, size }) => <LayoutDashboard size={size} color={color} />,
          }}
        />
        <Tabs.Screen
          name="bets"
          options={{
            title: 'Bets',
            tabBarIcon: ({ color, size }) => <Ticket size={size} color={color} />,
          }}
        />
        <Tabs.Screen
          name="history"
          options={{ title: '' }}
        />
        <Tabs.Screen
          name="promos"
          options={{
            title: 'Promos',
            tabBarIcon: ({ color, size }) => <Tag size={size} color={color} />,
          }}
        />
        <Tabs.Screen
          name="stats"
          options={{
            title: 'Stats',
            tabBarIcon: ({ color, size }) => <BarChart2 size={size} color={color} />,
          }}
        />
      </Tabs>
      <AddBetSheet visible={showAddBet} draft={addBetRequest} onClose={handleCloseAddBet} />
      <PromoSheet
        visible={showAddPromo}
        editingPromo={null}
        onClose={() => setShowAddPromo(false)}
      />
    </>
  );
}

export default function TabLayout() {
  return <TabLayoutInner />;
}
