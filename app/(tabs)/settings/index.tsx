import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput, Alert, Share, Platform, Modal, ActivityIndicator } from 'react-native';
import { Stack } from 'expo-router';
import { DollarSign, Hash, Download, Upload, Crown, ChevronRight, X, FileText, Info, FolderOpen, CheckCircle } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import * as DocumentPicker from 'expo-document-picker';
import { Colors } from '@/constants/colors';
import { useApp } from '@/providers/AppProvider';
import { TrackingMode } from '@/types/bet';
import PremiumModal from '@/components/PremiumModal';
import { generateSampleCSV } from '@/utils/csvImport';
import { LEAGUES, LEAGUE_TO_SPORT, SPORTSBOOKS } from '@/constants/sports';

const SPORT_ORDER = ['Football', 'Basketball', 'Baseball', 'Hockey', 'Soccer', 'Tennis', 'Golf', 'MMA'];

const LEAGUES_BY_SPORT: { sport: string; leagues: string[] }[] = SPORT_ORDER.map(sport => ({
  sport,
  leagues: LEAGUES.filter(l => l !== 'Other' && LEAGUE_TO_SPORT[l] === sport),
})).filter(g => g.leagues.length > 0);

type ImportMode = 'csv' | 'json';

export default function SettingsScreen() {
  const { settings, updateSettings, isPro, exportData, importCSV, importJSON, betCount, freeBetLimit } = useApp();
  const [showPremium, setShowPremium] = useState(false);
  const [editingUnit, setEditingUnit] = useState(false);
  const [unitValue, setUnitValue] = useState(String(settings.unitSize));
  const [showImportModal, setShowImportModal] = useState(false);
  const [importMode, setImportMode] = useState<ImportMode>('csv');
  const [importText, setImportText] = useState('');
  const [showSampleCSV, setShowSampleCSV] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [isPickingFile, setIsPickingFile] = useState(false);

  const toggleLeague = useCallback((league: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const current = settings.enabledLeagues ?? [];
    const updated = current.includes(league)
      ? current.filter(l => l !== league)
      : [...current, league];
    updateSettings({ enabledLeagues: updated });
  }, [settings.enabledLeagues, updateSettings]);

  const toggleSportsbook = useCallback((sportsbook: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const current = settings.enabledSportsbooks ?? [];
    const updated = current.includes(sportsbook)
      ? current.filter(s => s !== sportsbook)
      : [...current, sportsbook];
    updateSettings({ enabledSportsbooks: updated });
  }, [settings.enabledSportsbooks, updateSettings]);

  const handleTrackingMode = useCallback((mode: TrackingMode) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    updateSettings({ trackingMode: mode });
  }, [updateSettings]);

  const handleSaveUnit = useCallback(() => {
    const val = parseFloat(unitValue) || 25;
    updateSettings({ unitSize: val });
    setEditingUnit(false);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }, [unitValue, updateSettings]);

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
      Alert.alert(
        'Import Failed',
        result.errors.join('\n')
      );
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

      if (pickerResult.canceled || !pickerResult.assets?.length) {
        return;
      }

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

        <Text style={styles.sectionTitle}>Leagues</Text>
        <View style={styles.card}>
          <Text style={styles.label}>Select which leagues appear in your drop-downs</Text>
          {LEAGUES_BY_SPORT.map(({ sport, leagues }) => (
            <View key={sport}>
              <Text style={styles.sportHeader}>{sport}</Text>
              <View style={styles.leagueGrid}>
                {leagues.map(league => {
                  const selected = (settings.enabledLeagues ?? []).includes(league);
                  return (
                    <Pressable
                      key={league}
                      style={[styles.leagueChip, selected && styles.leagueChipActive]}
                      onPress={() => toggleLeague(league)}
                    >
                      <Text style={[styles.leagueChipText, selected && styles.leagueChipTextActive]}>{league}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))}
        </View>

        <Text style={styles.sectionTitle}>Sportsbooks</Text>
        <View style={styles.card}>
          <Text style={styles.label}>Select which sportsbooks appear in your drop-downs</Text>
          <View style={styles.leagueGrid}>
            {(SPORTSBOOKS.filter(s => s !== 'Other') as string[]).map(book => {
              const selected = (settings.enabledSportsbooks ?? []).includes(book);
              return (
                <Pressable
                  key={book}
                  style={[styles.leagueChip, selected && styles.leagueChipActive]}
                  onPress={() => toggleSportsbook(book)}
                >
                  <Text style={[styles.leagueChipText, selected && styles.leagueChipTextActive]}>{book}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <Text style={styles.sectionTitle}>Data</Text>
        <View style={styles.card}>
          <Pressable style={styles.menuRow} onPress={handleExport}>
            <View style={styles.menuLeft}>
              <Download size={18} color={Colors.gradientPink} />
              <Text style={styles.menuText}>Export Data (JSON)</Text>
            </View>
            <ChevronRight size={16} color={Colors.textMuted} />
          </Pressable>

          <View style={styles.divider} />

          <Pressable style={styles.menuRow} onPress={openImportModal} testID="import-data-btn">
            <View style={styles.menuLeft}>
              <Upload size={18} color={Colors.win} />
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
              <Pressable
                onPress={() => setShowImportModal(false)}
                style={styles.modalCloseBtn}
                hitSlop={12}
              >
                <X size={20} color={Colors.textMuted} />
              </Pressable>
            </View>

            <View style={styles.importModeTabs}>
              <Pressable
                style={[styles.importModeTab, importMode === 'csv' && styles.importModeTabActive]}
                onPress={() => { setImportMode('csv'); void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); }}
              >
                <FileText size={14} color={importMode === 'csv' ? Colors.white : Colors.textMuted} />
                <Text style={[styles.importModeTabText, importMode === 'csv' && styles.importModeTabTextActive]}>
                  CSV
                </Text>
              </Pressable>
              <Pressable
                style={[styles.importModeTab, importMode === 'json' && styles.importModeTabActive]}
                onPress={() => { setImportMode('json'); void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); }}
              >
                <Text style={[styles.importModeTabText, importMode === 'json' && styles.importModeTabTextActive]}>
                  {'{ }'} JSON
                </Text>
              </Pressable>
            </View>

            {importMode === 'csv' && (
              <Pressable
                style={styles.sampleRow}
                onPress={() => setShowSampleCSV(!showSampleCSV)}
              >
                <Info size={14} color={Colors.gradientPink} />
                <Text style={styles.sampleRowText}>
                  {showSampleCSV ? 'Hide' : 'View'} expected CSV format
                </Text>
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

            <Pressable
              style={styles.filePicker}
              onPress={handlePickFile}
              disabled={isPickingFile}
              testID="file-picker-btn"
            >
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
                <Pressable
                  hitSlop={12}
                  onPress={() => { setImportText(''); setSelectedFileName(null); }}
                >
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
              <Text style={styles.importBtnText}>
                Import {importMode === 'csv' ? 'CSV' : 'JSON'}
              </Text>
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
    backgroundColor: Colors.gradientPink,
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
    backgroundColor: Colors.gradientPink,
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
  divider: {
    height: 1,
    backgroundColor: Colors.border,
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
  sportHeader: {
    color: Colors.textMuted,
    fontSize: 11,
    fontWeight: '700' as const,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.8,
    marginBottom: 8,
    marginTop: 4,
  },
  leagueGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  leagueChip: {
    backgroundColor: Colors.cardLight,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  leagueChipActive: {
    borderColor: Colors.gradientPink,
    backgroundColor: Colors.gradientPink + '15',
  },
  leagueChipText: {
    color: Colors.textMuted,
    fontSize: 13,
    fontWeight: '600' as const,
  },
  leagueChipTextActive: {
    color: Colors.textPrimary,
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
  importBtnText: {
    color: Colors.white,
    fontSize: 16,
    fontWeight: '700' as const,
  },
});
