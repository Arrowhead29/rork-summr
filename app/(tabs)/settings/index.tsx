import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput, Alert, Share, Platform } from 'react-native';
import { Stack } from 'expo-router';
import { DollarSign, Hash, Download, Crown, ChevronRight } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import { useApp } from '@/providers/AppProvider';
import { TrackingMode } from '@/types/bet';
import PremiumModal from '@/components/PremiumModal';

export default function SettingsScreen() {
  const { settings, updateSettings, isPro, exportData, betCount, freeBetLimit } = useApp();
  const [showPremium, setShowPremium] = useState(false);
  const [editingUnit, setEditingUnit] = useState(false);
  const [unitValue, setUnitValue] = useState(String(settings.unitSize));

  const handleTrackingMode = useCallback((mode: TrackingMode) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    updateSettings({ trackingMode: mode });
  }, [updateSettings]);

  const handleSaveUnit = useCallback(() => {
    const val = parseFloat(unitValue) || 25;
    updateSettings({ unitSize: val });
    setEditingUnit(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }, [unitValue, updateSettings]);

  const handleExport = useCallback(async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const data = exportData();
    if (Platform.OS === 'web') {
      try {
        await navigator.clipboard.writeText(data);
        Alert.alert('Exported', 'Data copied to clipboard');
      } catch {
        Alert.alert('Export Data', data.slice(0, 500) + '...');
      }
    } else {
      try {
        await Share.share({ message: data });
      } catch {
        Alert.alert('Error', 'Could not export data');
      }
    }
  }, [exportData]);

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: 'Settings', headerShown: true }} />
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>

        {!isPro && (
          <Pressable style={styles.proCard} onPress={() => setShowPremium(true)}>
            <View style={styles.proLeft}>
              <Crown size={20} color={Colors.gradientYellow} />
              <View>
                <Text style={styles.proTitle}>Upgrade to Pro</Text>
                <Text style={styles.proSubtitle}>{betCount}/{freeBetLimit} free bets used</Text>
              </View>
            </View>
            <ChevronRight size={18} color={Colors.textMuted} />
          </Pressable>
        )}

        <Text style={styles.sectionTitle}>Tracking</Text>
        <View style={styles.card}>
          <Text style={styles.label}>Tracking Mode</Text>
          <View style={styles.toggleRow}>
            <Pressable
              style={[styles.toggleBtn, settings.trackingMode === 'dollars' && styles.toggleBtnActive]}
              onPress={() => handleTrackingMode('dollars')}
            >
              <DollarSign size={16} color={settings.trackingMode === 'dollars' ? Colors.white : Colors.textMuted} />
              <Text style={[styles.toggleText, settings.trackingMode === 'dollars' && styles.toggleTextActive]}>
                Dollars
              </Text>
            </Pressable>
            <Pressable
              style={[styles.toggleBtn, settings.trackingMode === 'units' && styles.toggleBtnActive]}
              onPress={() => handleTrackingMode('units')}
            >
              <Hash size={16} color={settings.trackingMode === 'units' ? Colors.white : Colors.textMuted} />
              <Text style={[styles.toggleText, settings.trackingMode === 'units' && styles.toggleTextActive]}>
                Units
              </Text>
            </Pressable>
          </View>

          {settings.trackingMode === 'units' && (
            <View style={styles.unitRow}>
              <Text style={styles.label}>Unit Size</Text>
              {editingUnit ? (
                <View style={styles.unitEditRow}>
                  <TextInput
                    style={styles.unitInput}
                    value={unitValue}
                    onChangeText={setUnitValue}
                    keyboardType="numeric"
                    autoFocus
                    testID="unit-size-edit"
                  />
                  <Pressable style={styles.saveBtn} onPress={handleSaveUnit}>
                    <Text style={styles.saveBtnText}>Save</Text>
                  </Pressable>
                </View>
              ) : (
                <Pressable onPress={() => { setEditingUnit(true); setUnitValue(String(settings.unitSize)); }}>
                  <Text style={styles.valueText}>${settings.unitSize}</Text>
                </Pressable>
              )}
            </View>
          )}
        </View>

        <Text style={styles.sectionTitle}>Data</Text>
        <View style={styles.card}>
          <Pressable style={styles.menuRow} onPress={handleExport}>
            <View style={styles.menuLeft}>
              <Download size={18} color={Colors.gradientOrange} />
              <Text style={styles.menuText}>Export Data (JSON)</Text>
            </View>
            <ChevronRight size={16} color={Colors.textMuted} />
          </Pressable>
        </View>

        {isPro && (
          <View style={styles.proBadge}>
            <Crown size={16} color={Colors.gradientYellow} />
            <Text style={styles.proBadgeText}>Pro Active</Text>
          </View>
        )}

        <View style={styles.bottomSpacer} />
      </ScrollView>

      <PremiumModal visible={showPremium} onClose={() => setShowPremium(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    padding: 16,
  },
  proCard: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 24,
    borderWidth: 1,
    borderColor: Colors.gradientOrange + '40',
  },
  proLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  proTitle: {
    color: Colors.textPrimary,
    fontSize: 15,
    fontWeight: '700' as const,
  },
  proSubtitle: {
    color: Colors.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  sectionTitle: {
    color: Colors.textMuted,
    fontSize: 12,
    fontWeight: '600' as const,
    textTransform: 'uppercase' as const,
    letterSpacing: 1,
    marginBottom: 8,
    marginLeft: 4,
  },
  card: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 16,
    marginBottom: 24,
    gap: 14,
  },
  label: {
    color: Colors.textSecondary,
    fontSize: 14,
    fontWeight: '500' as const,
  },
  toggleRow: {
    flexDirection: 'row',
    gap: 8,
  },
  toggleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: Colors.cardLight,
  },
  toggleBtnActive: {
    backgroundColor: Colors.gradientOrange,
  },
  toggleText: {
    color: Colors.textMuted,
    fontSize: 14,
    fontWeight: '600' as const,
  },
  toggleTextActive: {
    color: Colors.white,
  },
  unitRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  unitEditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  unitInput: {
    backgroundColor: Colors.cardLight,
    color: Colors.textPrimary,
    fontSize: 16,
    fontWeight: '600' as const,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    minWidth: 70,
    textAlign: 'center',
  },
  saveBtn: {
    backgroundColor: Colors.gradientOrange,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 8,
  },
  saveBtnText: {
    color: Colors.white,
    fontSize: 13,
    fontWeight: '700' as const,
  },
  valueText: {
    color: Colors.textPrimary,
    fontSize: 16,
    fontWeight: '600' as const,
  },
  menuRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  menuLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  menuText: {
    color: Colors.textPrimary,
    fontSize: 15,
  },
  proBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
  },
  proBadgeText: {
    color: Colors.gradientYellow,
    fontSize: 14,
    fontWeight: '700' as const,
  },
  bottomSpacer: {
    height: 40,
  },
});
