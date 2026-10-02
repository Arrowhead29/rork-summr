import React, { useState, useEffect, useRef, useMemo } from 'react';
import { View, StyleSheet, Pressable, AppState } from 'react-native';
import { Tabs, usePathname, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { LayoutDashboard, Ticket, Plus, Tag, BarChart2 } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/providers/ThemeProvider';
import { useApp } from '@/providers/AppProvider';
import AddBetSheet from '@/components/AddBetSheet';
import PromoSheet from '@/components/PromoSheet';
import DeleteUndo from '@/components/DeleteUndo';
import { maybeDailyBackup } from '@/utils/backups';

function AddButton() {
  return (
    <View style={fabStyles.wrapper}>
      <LinearGradient
        colors={['#00B2A9', '#EF426F', '#FF8200']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={fabStyles.button}
      >
        <Plus size={28} color="#FFFFFF" strokeWidth={3} />
      </LinearGradient>
    </View>
  );
}

const fabStyles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    top: -22,
    alignSelf: 'center',
  },
  tabTarget: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  button: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#EF426F',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 8,
  },
});

function TabLayoutInner() {
  const [showAddBet, setShowAddBet] = useState(false);
  const [showAddPromo, setShowAddPromo] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const { settings, isLoading, addBetRequest, clearAddBetRequest } = useApp();
  const hasInitialized = useRef(false);
  const C = useColors();

  // Long-pressing a day in the calendar asks for the add-bet sheet dated that
  // day, and a promo's Bet It for one filled in from the promo; the sheet
  // lives here, so open it when one arrives.
  useEffect(() => {
    if (addBetRequest) setShowAddBet(true);
  }, [addBetRequest]);

  const handleCloseAddBet = () => {
    setShowAddBet(false);
    clearAddBetRequest();
  };

  const tabBarStyle = useMemo(() => ({
    backgroundColor: C.tabBar,
    borderTopColor: C.tabBarBorder,
    borderTopWidth: 0.5,
  }), [C]);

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
        screenOptions={{
          headerShown: false,
          tabBarStyle,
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
          options={{
            title: '',
            tabBarIcon: () => <AddButton />,
            tabBarLabel: () => null,
            tabBarButton: () => (
              <Pressable
                style={fabStyles.tabTarget}
                onPress={handleFabPress}
                testID="add-fab-tab"
              >
                <AddButton />
              </Pressable>
            ),
          }}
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
      <DeleteUndo />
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
