import React, { useState, useCallback, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Switch, Alert, Share, Platform, Modal, ActivityIndicator, TextInput } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { DollarSign, Hash, Download, Upload, Crown, ChevronRight, X, FileText, Info, FolderOpen, CheckCircle, Trophy, BarChart2 } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import * as DocumentPicker from 'expo-document-picker';
import { Colors } from '@/constants/colors';
import { useApp } from '@/providers/AppProvider';
import { TrackingMode } from '@/types/bet';
import PremiumModal from '@/components/PremiumModal';
import { generateSampleCSV } from '@/utils/csvImport';

type ImportMode = 'csv' | 'json';

export default function SettingsScreen() {
  const router = useRouter();
  const { settings, updateSettings, isPro, exportData, importCSV, importJSON, betCount, freeBetLimit } = useApp();
  const [showPremium, setShowPremium] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importMode, setImportMode] = useState<ImportMode>('csv');
  const [importText, setImportText] = useState('');
  const [showSampleCSV, setShowSampleCSV] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [isPickingFile, setIsPickingFile] = useState(false);

  const isUnits = settings.trackingMode === 'units';
  const [unitSizeInput, setUnitSizeInput] = useState(String(settings.unitSize ?? 25));

  useEffect(() => {
    setUnitSizeInput(String(settings.unitSize ?? 25));
  }, [settings.unitSize]);

  const handleUnitSizeBlur = useCallback(() => {
    const parsed = parseFloat(unitSizeInput);
    if (!isNaN(parsed) && parsed > 0) {
      updateSettings({ unitSize: parsed });
    } else {
      setUnitSizeInput(String(settings.unitSize ?? 25));
    }
  }, [unitSizeInput, settings.unitSize, updateSettings]);

  const handleTrackingToggle = useCallback((value: boolean) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    updateSettings({ trackingMode: (value ? 'units' : 'dollars') as TrackingMode });
  }, [updateSettings]);

  const handleExport = useCallback(async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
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

  const handleImport = useCallback(() => {
    if (!importText.trim()) {
      Alert.alert('No File', 'Please select a file first');
      return;
    }

    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    const result = importMode === 'csv'
      ? importCSV(importText)
      : importJSON(importText);

    if (result.imported > 0) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const errorMsg = result.errors.length > 0
        ? `\n\n${result.errors.length} row(s) skipped:\n${result.errors.slice(0, 3).join('\n')}`
        : '';
      Alert.alert(
        'Import Complete',
        `Successfully imported ${result.imported} bet(s).${errorMsg}`
      );
      setShowImportModal(false);
      setImportText('');
      setSelectedFileName(null);
    } else {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      Alert.alert('Import Failed', result.errors.join('\n'));
    }
  }, [importText, importMode, importCSV, importJSON]);

  const handlePickFile = useCallback(async () => {
    try {
      setIsPickingFile(true);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

      const pickerResult = await DocumentPicker.getDocumentAsync({
        type: importMode === 'csv'
          ? ['text/csv', 'text/plain', 'text/comma-separated-values', 'application/csv', '*/*']
          : ['application/json', 'text/plain', '*/*'],
        copyToCacheDirectory: true,
      });

      if (pickerResult.canceled || !pickerResult.assets?.length) return;

      const asset = pickerResult.assets[0];
      console.log('[Import] Picked file:', asset.name, asset.uri);

      const response = await fetch(asset.uri);
      const text = await response.text();

      console.log('[Import] File content length:', text.length);
      setImportText(text);
      setSelectedFileName(asset.name);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      console.error('[Import] File pick error:', err);
      Alert.alert('Error', 'Could not read the selected file. Please try again.');
    } finally {
      setIsPickingFile(false);
    }
  }, [importMode]);

  const openImportModal = useCallback(() => {
    setImportText('');
    setImportMode('csv');
    setShowSampleCSV(false);
    setSelectedFileName(null);
    setShowImportModal(true);
  }, []);

  const enabledLeaguesCount = (settings.enabledLeagues ?? []).length;
  const enabledSportsbooksCount = (settings.enabledSportsbooks ?? []).length;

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

        <Text style={styles.sectionTitle}>Preferences</Text>
        <View style={styles.card}>
          <View style={styles.menuRow}>
            <View style={styles.menuLeft}>
              {isUnits
                ? <Hash size={18} color={Colors.gradientPink} />
                : <DollarSign size={18} color={Colors.gradientPink} />
              }
              <View>
                <Text style={styles.menuText}>Tracking Mode</Text>
                <Text style={styles.menuSub}>{isUnits ? 'Units' : 'Dollars'}</Text>
              </View>
            </View>
            <View style={styles.toggleLabelRow}>
              <Text style={styles.toggleLabel}>{isUnits ? 'Units' : 'Dollars'}</Text>
              <Switch
                value={isUnits}
                onValueChange={handleTrackingToggle}
                trackColor={{ false: Colors.cardLight, true: Colors.gradientPink + 'AA' }}
                thumbColor={isUnits ? Colors.gradientPink : Colors.textMuted}
                testID="tracking-mode-toggle"
              />
            </View>
          </View>

          {isUnits && (
            <>
              <View style={styles.divider} />
              <View style={styles.menuRow}>
                <View style={styles.menuLeft}>
                  <View style={styles.unitDollarIcon}>
                    <Text style={styles.unitDollarText}>$</Text>
                  </View>
                  <View>
                    <Text style={styles.menuText}>Unit Size</Text>
                    <Text style={styles.menuSub}>Dollar value per unit</Text>
                  </View>
                </View>
                <TextInput
                  style={styles.unitSizeInput}
                  value={unitSizeInput}
                  onChangeText={setUnitSizeInput}
                  onBlur={handleUnitSizeBlur}
                  keyboardType="decimal-pad"
                  returnKeyType="done"
                  onSubmitEditing={handleUnitSizeBlur}
                  testID="unit-size-input"
                />
              </View>
            </>
          )}

          <View style={styles.divider} />

          <Pressable
            style={styles.menuRow}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.push('/(tabs)/settings/leagues' as never);
            }}
          >
            <View style={styles.menuLeft}>
              <View style={styles.iconBox}>
                <Trophy size={16} color={Colors.gradientPink} />
              </View>
              <View>
                <Text style={styles.menuText}>Leagues</Text>
                <Text style={styles.menuSub}>
                  {enabledLeaguesCount > 0 ? `${enabledLeaguesCount} selected` : 'None selected'}
                </Text>
              </View>
            </View>
            <ChevronRight size={18} color={Colors.textMuted} />
          </Pressable>

          <View style={styles.divider} />

          <Pressable
            style={styles.menuRow}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.push('/(tabs)/settings/sportsbooks' as never);
            }}
          >
            <View style={styles.menuLeft}>
              <View style={styles.iconBox}>
                <BarChart2 size={16} color={Colors.gradientPink} />
              </View>
              <View>
                <Text style={styles.menuText}>Sportsbooks</Text>
                <Text style={styles.menuSub}>
                  {enabledSportsbooksCount > 0 ? `${enabledSportsbooksCount} selected` : 'None selected'}
                </Text>
              </View>
            </View>
            <ChevronRight size={18} color={Colors.textMuted} />
          </Pressable>
        </View>

        <Text style={styles.sectionTitle}>Data</Text>
        <View style={styles.card}>
          <Pressable style={styles.menuRow} onPress={handleExport}>
            <View style={styles.menuLeft}>
              <Upload size={18} color={Colors.gradientPink} />
              <Text style={styles.menuText}>Export Data (JSON)</Text>
            </View>
            <ChevronRight size={16} color={Colors.textMuted} />
          </Pressable>

          <View style={styles.divider} />

          <Pressable style={styles.menuRow} onPress={openImportModal} testID="import-data-btn">
            <View style={styles.menuLeft}>
              <Download size={18} color={Colors.gradientPink} />
              <Text style={styles.menuText}>Import Bets (CSV / JSON)</Text>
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

      <Modal
        visible={showImportModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowImportModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Import Bets</Text>
              <Pressable onPress={() => setShowImportModal(false)} style={styles.modalCloseBtn} hitSlop={12}>
                <X size={20} color={Colors.textMuted} />
              </Pressable>
            </View>

            <View style={styles.importModeTabs}>
              <Pressable
                style={[styles.importModeTab, importMode === 'csv' && styles.importModeTabActive]}
                onPress={() => { setImportMode('csv'); void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); }}
              >
                <FileText size={14} color={importMode === 'csv' ? Colors.white : Colors.textMuted} />
                <Text style={[styles.importModeTabText, importMode === 'csv' && styles.importModeTabTextActive]}>CSV</Text>
              </Pressable>
              <Pressable
                style={[styles.importModeTab, importMode === 'json' && styles.importModeTabActive]}
                onPress={() => { setImportMode('json'); void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); }}
              >
                <Text style={[styles.importModeTabText, importMode === 'json' && styles.importModeTabTextActive]}>{'{ }'} JSON</Text>
              </Pressable>
            </View>

            {importMode === 'csv' && (
              <Pressable style={styles.sampleRow} onPress={() => setShowSampleCSV(!showSampleCSV)}>
                <Info size={14} color={Colors.gradientPink} />
                <Text style={styles.sampleRowText}>{showSampleCSV ? 'Hide' : 'View'} expected CSV format</Text>
              </Pressable>
            )}

            {showSampleCSV && importMode === 'csv' && (
              <View style={styles.sampleBox}>
                <Text style={styles.sampleText} selectable>{generateSampleCSV()}</Text>
              </View>
            )}

            <Text style={styles.importHint}>
              {importMode === 'csv'
                ? 'Select a CSV file with headers: sport, betType, odds, stake, result, team, league, sportsbook, note, isFreeBet, date'
                : 'Select a JSON file exported from Summr or containing an array of bet objects'}
            </Text>

            <Pressable style={styles.filePicker} onPress={handlePickFile} disabled={isPickingFile} testID="file-picker-btn">
              {isPickingFile ? (
                <ActivityIndicator size="small" color={Colors.gradientPink} />
              ) : selectedFileName ? (
                <CheckCircle size={20} color={Colors.win} />
              ) : (
                <FolderOpen size={20} color={Colors.gradientPink} />
              )}
              <View style={styles.filePickerTextContainer}>
                <Text style={styles.filePickerLabel}>
                  {isPickingFile ? 'Opening picker...' : selectedFileName ? 'File selected' : 'Choose file from device'}
                </Text>
                {selectedFileName && (
                  <Text style={styles.filePickerName} numberOfLines={1}>{selectedFileName}</Text>
                )}
              </View>
              {selectedFileName && !isPickingFile && (
                <Pressable hitSlop={12} onPress={() => { setImportText(''); setSelectedFileName(null); }}>
                  <X size={16} color={Colors.textMuted} />
                </Pressable>
              )}
            </Pressable>

            <Pressable
              style={[styles.importBtn, !importText.trim() && styles.importBtnDisabled]}
              onPress={handleImport}
              disabled={!importText.trim()}
              testID="import-submit-btn"
            >
              <Upload size={18} color={Colors.white} />
              <Text style={styles.importBtnText}>Import {importMode === 'csv' ? 'CSV' : 'JSON'}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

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
    borderColor: Colors.gradientPink + '40',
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
    marginBottom: 24,
    overflow: 'hidden',
  },
  menuRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  menuLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  menuText: {
    color: Colors.textPrimary,
    fontSize: 15,
    fontWeight: '500' as const,
  },
  menuSub: {
    color: Colors.textMuted,
    fontSize: 12,
    marginTop: 1,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.border,
    marginLeft: 16,
  },
  toggleLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  toggleLabel: {
    color: Colors.textMuted,
    fontSize: 13,
    fontWeight: '500' as const,
  },
  iconBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: Colors.cardLight,
    alignItems: 'center',
    justifyContent: 'center',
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
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: Colors.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 40,
    maxHeight: '90%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    color: Colors.textPrimary,
    fontSize: 20,
    fontWeight: '700' as const,
  },
  modalCloseBtn: {
    padding: 4,
  },
  importModeTabs: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  importModeTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: Colors.cardLight,
  },
  importModeTabActive: {
    backgroundColor: Colors.gradientPink,
  },
  importModeTabText: {
    color: Colors.textMuted,
    fontSize: 14,
    fontWeight: '600' as const,
  },
  importModeTabTextActive: {
    color: Colors.white,
  },
  sampleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  sampleRowText: {
    color: Colors.gradientPink,
    fontSize: 13,
    fontWeight: '500' as const,
  },
  sampleBox: {
    backgroundColor: Colors.card,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  sampleText: {
    color: Colors.textSecondary,
    fontSize: 11,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    lineHeight: 16,
  },
  importHint: {
    color: Colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
    marginBottom: 10,
  },
  filePicker: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.card,
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderStyle: 'dashed' as const,
  },
  filePickerTextContainer: {
    flex: 1,
  },
  filePickerLabel: {
    color: Colors.textSecondary,
    fontSize: 14,
    fontWeight: '500' as const,
  },
  filePickerName: {
    color: Colors.gradientPink,
    fontSize: 12,
    fontWeight: '600' as const,
    marginTop: 2,
  },
  importBtn: {
    backgroundColor: Colors.win,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
    borderRadius: 14,
  },
  importBtnDisabled: {
    opacity: 0.4,
  },
  unitDollarIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: Colors.cardLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unitDollarText: {
    color: Colors.gradientPink,
    fontSize: 16,
    fontWeight: '700' as const,
  },
  unitSizeInput: {
    backgroundColor: Colors.cardLight,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    color: Colors.textPrimary,
    fontSize: 16,
    fontWeight: '600' as const,
    minWidth: 80,
    textAlign: 'right' as const,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  importBtnText: {
    color: Colors.white,
    fontSize: 16,
    fontWeight: '700' as const,
  },
});
