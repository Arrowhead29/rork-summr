import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Image, AppState, AppStateStatus } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as LocalAuthentication from 'expo-local-authentication';
import { Lock } from 'lucide-react-native';
import { ColorScheme, Shadows, DarkShadows } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { useApp } from '@/providers/AppProvider';

interface AppLockGateProps {
  children: React.ReactNode;
}

/**
 * Holds the app behind Face ID, Touch ID or the device passcode when App Lock
 * is on in Settings.
 *
 * The app stays mounted underneath and the lock is drawn over it, so unlocking
 * puts you back on the screen you left rather than at the dashboard.
 */
export default function AppLockGate({ children }: AppLockGateProps) {
  const { settings, settingsLoading, updateSettings } = useApp();
  const Colors = useColors();
  const isDark = useIsDark();
  const styles = useMemo(() => makeStyles(Colors, isDark), [Colors, isDark]);

  const appLock = settings.appLock === true;
  const [unlocked, setUnlocked] = useState(false);
  /**
   * Covers the screen while the app is merely inactive — the moment iOS takes
   * the picture it shows in the app switcher. Separate from `unlocked` because
   * going inactive must not trigger a scan: the Face ID sheet itself makes the
   * app inactive, which would prompt on top of the prompt.
   */
  const [obscured, setObscured] = useState(false);
  const [failed, setFailed] = useState(false);

  // Read inside the AppState listener, which is subscribed once and would
  // otherwise close over the values from the render that created it.
  const appLockRef = useRef(appLock);
  const unlockedRef = useRef(unlocked);
  appLockRef.current = appLock;
  unlockedRef.current = unlocked;

  const promptingRef = useRef(false);
  // Kept in a ref so `authenticate` — and the AppState listener built on it —
  // stays the same function for the life of the app.
  const updateSettingsRef = useRef(updateSettings);
  updateSettingsRef.current = updateSettings;

  const authenticate = useCallback(async () => {
    if (promptingRef.current) return;
    promptingRef.current = true;
    try {
      const level = await LocalAuthentication.getEnrolledLevelAsync();
      if (level === LocalAuthentication.SecurityLevel.NONE) {
        // Face ID and the device passcode were both removed after the lock was
        // turned on, so there is no way left to satisfy it. Rather than strand
        // anyone outside their own data, the lock turns itself off.
        updateSettingsRef.current({ appLock: false });
        setUnlocked(true);
        setFailed(false);
        return;
      }
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock Summr',
        cancelLabel: 'Cancel',
      });
      if (result.success) {
        setUnlocked(true);
        setFailed(false);
      } else {
        setFailed(true);
      }
    } catch {
      // Left locked, with the button below to try again.
      setFailed(true);
    } finally {
      promptingRef.current = false;
    }
  }, []);

  /**
   * The cold start is the only prompt this effect makes. Turning the lock on
   * in Settings doesn't prompt again — that toggle already asked for a scan —
   * and re-locking after the background belongs to the AppState listener,
   * which prompts once the app is back in front rather than while it's away.
   */
  const startupCheckedRef = useRef(false);
  useEffect(() => {
    if (settingsLoading) return;
    const firstLook = !startupCheckedRef.current;
    startupCheckedRef.current = true;
    if (!appLock) {
      setUnlocked(true);
      return;
    }
    if (firstLook) void authenticate();
  }, [settingsLoading, appLock, authenticate]);

  useEffect(() => {
    let previous: AppStateStatus = AppState.currentState;
    const sub = AppState.addEventListener('change', next => {
      const wasBackgrounded = previous === 'background';
      previous = next;
      if (!appLockRef.current) return;

      if (next === 'background') {
        unlockedRef.current = false;
        setObscured(true);
        setUnlocked(false);
        setFailed(false);
      } else if (next === 'inactive') {
        setObscured(true);
      } else if (next === 'active') {
        setObscured(false);
        // Only after a real trip to the background. Coming back from merely
        // inactive is what happens when a prompt is dismissed, and prompting
        // again there would make the lock impossible to cancel out of.
        if (wasBackgrounded && !unlockedRef.current) void authenticate();
      }
    });
    return () => sub.remove();
  }, [authenticate]);

  // Until the stored settings arrive there is no way to know whether this
  // should be locked, so nothing is shown. It is an AsyncStorage read, and the
  // gradient behind this is the same one the splash screen ends on.
  if (settingsLoading) return <View style={styles.blank} />;

  const showLock = appLock && (!unlocked || obscured);

  return (
    <View style={styles.root}>
      {/* Covered, the app underneath is hidden from VoiceOver too — otherwise
          it would read out the bets the lock is there to hide. */}
      <View
        style={styles.root}
        accessibilityElementsHidden={showLock}
        importantForAccessibility={showLock ? 'no-hide-descendants' : 'auto'}
      >
        {children}
      </View>
      {showLock && (
        <View style={styles.overlay} accessibilityViewIsModal>
          <Image
            source={require('@/assets/images/logo.png')}
            style={styles.logo}
            resizeMode="contain"
          />
          <View style={styles.lockBadge}>
            <Lock size={18} color={Colors.textMuted} />
            <Text style={styles.lockText}>Summr is locked</Text>
          </View>
          {!unlocked && (
            <Pressable onPress={() => void authenticate()} testID="app-lock-unlock">
              <LinearGradient
                colors={[Colors.gradientTeal, Colors.gradientFuschia, Colors.gradientOrange]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.unlockBtn}
              >
                <Text style={styles.unlockBtnText}>{failed ? 'Try Again' : 'Unlock'}</Text>
              </LinearGradient>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

function makeStyles(C: ColorScheme, isDark: boolean) {
  return StyleSheet.create({
    root: {
      flex: 1,
    },
    blank: {
      flex: 1,
    },
    overlay: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: C.background,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 18,
      paddingHorizontal: 40,
    },
    logo: {
      width: 130,
      height: 130,
    },
    lockBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    lockText: {
      color: C.textMuted,
      fontSize: 15,
      fontWeight: '600' as const,
    },
    unlockBtn: {
      paddingVertical: 15,
      paddingHorizontal: 52,
      borderRadius: 16,
      alignItems: 'center',
      marginTop: 6,
      ...(isDark ? DarkShadows.button : Shadows.button),
    },
    unlockBtnText: {
      color: C.white,
      fontSize: 16,
      fontWeight: '700' as const,
    },
  });
}
