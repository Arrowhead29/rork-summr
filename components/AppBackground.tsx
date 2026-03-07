import React from 'react';
import { View, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors } from '@/constants/colors';

interface AppBackgroundProps {
  children: React.ReactNode;
}

export default function AppBackground({ children }: AppBackgroundProps) {
  return (
    <View style={styles.container}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: Colors.background }]} />

      <LinearGradient
        colors={['rgba(30, 80, 255, 0.32)', 'rgba(30, 80, 255, 0.0)']}
        style={styles.blobTopRight}
      />

      <LinearGradient
        colors={['rgba(255, 90, 40, 0.24)', 'rgba(255, 90, 40, 0.0)']}
        style={styles.blobBottomLeft}
      />

      <LinearGradient
        colors={['rgba(120, 40, 220, 0.20)', 'rgba(120, 40, 220, 0.0)']}
        style={styles.blobMidLeft}
      />

      <LinearGradient
        colors={['rgba(0, 180, 160, 0.16)', 'rgba(0, 180, 160, 0.0)']}
        style={styles.blobTopLeft}
      />

      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  blobTopRight: {
    position: 'absolute',
    top: -140,
    right: -140,
    width: 420,
    height: 420,
    borderRadius: 210,
  },
  blobBottomLeft: {
    position: 'absolute',
    bottom: 60,
    left: -110,
    width: 340,
    height: 340,
    borderRadius: 170,
  },
  blobMidLeft: {
    position: 'absolute',
    top: '38%',
    left: -80,
    width: 300,
    height: 300,
    borderRadius: 150,
  },
  blobTopLeft: {
    position: 'absolute',
    top: 200,
    right: -60,
    width: 260,
    height: 260,
    borderRadius: 130,
  },
});
