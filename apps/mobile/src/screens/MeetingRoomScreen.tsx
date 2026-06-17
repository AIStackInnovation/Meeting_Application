// ============================================================
// AVI Meet Mobile — Meeting Room Screen (Scaffold / Placeholder)
//
// ⚠️ IMPORTANT: LiveKit video calling on React Native requires
// native WebRTC packages (@livekit/react-native) which do NOT
// work in Expo Go. You must use an Expo development build:
//   npx expo run:android
//   npx expo run:ios
//
// This screen is a placeholder showing the expected UI structure.
// See: https://docs.livekit.io/realtime/quickstarts/expo/
// ============================================================

import React from 'react';
import { View, Text, StyleSheet, SafeAreaView, TouchableOpacity } from 'react-native';

interface Props {
  roomName: string;
  displayName: string;
  onNavigate: (screen: string, params?: any) => void;
}

export default function MeetingRoomScreen({ roomName, displayName, onNavigate }: Props) {
  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.statusDot} />
        <Text style={styles.headerTitle}>Meeting</Text>
        <Text style={styles.headerRoom}>{roomName}</Text>
      </View>

      {/* Placeholder video area */}
      <View style={styles.videoArea}>
        <View style={styles.placeholderCard}>
          <Text style={styles.placeholderEmoji}>🎥</Text>
          <Text style={styles.placeholderTitle}>Video Room Placeholder</Text>
          <Text style={styles.placeholderText}>
            LiveKit video requires an Expo development build with native modules.
            {'\n\n'}
            Run: npx expo run:android
            {'\n'}
            Then install: @livekit/react-native
          </Text>
        </View>
      </View>

      {/* Mock control bar */}
      <View style={styles.controls}>
        <TouchableOpacity style={styles.controlBtn}>
          <Text style={styles.controlIcon}>🎤</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.controlBtn}>
          <Text style={styles.controlIcon}>📷</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.controlBtn}>
          <Text style={styles.controlIcon}>🖥️</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.controlBtn, styles.leaveBtn]}
          onPress={() => onNavigate('home')}
        >
          <Text style={styles.controlIcon}>📞</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0c0a20' },
  header: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingHorizontal: 16, paddingVertical: 12,
    borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#4ade80' },
  headerTitle: { fontSize: 14, fontWeight: '600', color: '#fff' },
  headerRoom: { fontSize: 12, color: '#6b7280', fontFamily: 'monospace' },
  videoArea: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  placeholderCard: {
    backgroundColor: '#151237', borderRadius: 16, padding: 32,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center', maxWidth: 320,
  },
  placeholderEmoji: { fontSize: 48, marginBottom: 16 },
  placeholderTitle: { fontSize: 18, fontWeight: 'bold', color: '#fff', marginBottom: 12 },
  placeholderText: { fontSize: 13, color: '#9ca3af', textAlign: 'center', lineHeight: 20 },
  controls: {
    flexDirection: 'row', justifyContent: 'center', gap: 16,
    paddingVertical: 20, paddingHorizontal: 16,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.05)',
  },
  controlBtn: {
    width: 52, height: 52, borderRadius: 26, backgroundColor: '#1e1b4b',
    justifyContent: 'center', alignItems: 'center',
  },
  leaveBtn: { backgroundColor: '#dc2626' },
  controlIcon: { fontSize: 20 },
});
