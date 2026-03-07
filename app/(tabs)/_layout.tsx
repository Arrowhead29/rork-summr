import React, { useState } from 'react';
import { View, StyleSheet, Pressable, Platform } from 'react-native';
import { Tabs } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { LayoutDashboard, Clock, Settings, Plus, Tag } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import AddBetSheet from '@/components/AddBetSheet';
import { GlassView } from 'expo-glass-effect';

function TabBarBackground() {
  if (Platform.OS === 'ios') {
    return <GlassView style={StyleSheet.absoluteFill} />;
  }
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        {
          backgroundColor: 'rgba(7, 10, 26, 0.94)',
          borderTopWidth: 0.5,
          borderTopColor: 'rgba(255, 255, 255, 0.10)',
        },
      ]}
    />
  );
}

function AddButton() {
  return (
    <View style={fabStyles.wrapper}>
      <LinearGradient
        colors={[Colors.gradientPink, Colors.gradientOrange, Colors.gradientYellow]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={fabStyles.button}
      >
        <Plus size={28} color={Colors.white} strokeWidth={3} />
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
    shadowColor: Colors.gradientOrange,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 14,
    elevation: 8,
  },
});

export default function TabLayout() {
  const [showAddBet, setShowAddBet] = useState(false);

  return (
    <>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarStyle: {
            backgroundColor: 'transparent',
            borderTopWidth: 0,
            elevation: 0,
          },
          tabBarBackground: () => <TabBarBackground />,
          tabBarActiveTintColor: Colors.tabActive,
          tabBarInactiveTintColor: Colors.tabInactive,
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
          name="promos"
          options={{
            title: 'Promos',
            tabBarIcon: ({ color, size }) => <Tag size={size} color={color} />,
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
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                  setShowAddBet(true);
                }}
                testID="add-bet-tab"
              >
                <AddButton />
              </Pressable>
            ),
          }}
        />
        <Tabs.Screen
          name="bets"
          options={{
            title: 'History',
            tabBarIcon: ({ color, size }) => <Clock size={size} color={color} />,
          }}
        />
        <Tabs.Screen
          name="settings"
          options={{
            title: 'Settings',
            tabBarIcon: ({ color, size }) => <Settings size={size} color={color} />,
          }}
        />
      </Tabs>
      <AddBetSheet visible={showAddBet} onClose={() => setShowAddBet(false)} />
    </>
  );
}
