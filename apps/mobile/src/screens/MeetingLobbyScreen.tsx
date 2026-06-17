// ============================================================
// AVI Meet Mobile — Meeting Lobby Screen (Scaffold)
// ============================================================

import React from 'react';
import { View, Text, StyleSheet, SafeAreaView } from 'react-native';
import AppButton from '../components/AppButton';

interface Props {
  roomName: string;
  displayName: string;
  onNavigate: (screen: string, params?: any) => void;
}

export default function MeetingLobbyScreen({ roomName, displayName, onNavigate }: Props) {
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>● Ready to join</Text>
        </View>

        <Text style={styles.title}>Meeting</Text>
        <Text style={styles.roomCode}>{roomName}</Text>

        {/* Avatar preview */}
        <View style={styles.preview}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {displayName.charAt(0).toUpperCase()}
            </Text>
          </View>
          <Text style={styles.nameLabel}>{displayName}</Text>
        </View>

        <View style={styles.actions}>
          <AppButton
            title="Join Meeting"
            onPress={() => onNavigate('room', { roomName, displayName })}
          />
          <AppButton
            title="Back to Home"
            variant="secondary"
            onPress={() => onNavigate('home')}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0c0a20' },
  content: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  badge: {
    backgroundColor: 'rgba(34,211,238,0.1)', paddingHorizontal: 12, paddingVertical: 6,
    borderRadius: 20, marginBottom: 16,
  },
  badgeText: { color: '#22d3ee', fontSize: 12, fontWeight: '600' },
  title: { fontSize: 24, fontWeight: 'bold', color: '#fff', marginBottom: 8 },
  roomCode: { fontSize: 14, color: '#6b7280', fontFamily: 'monospace', marginBottom: 24 },
  preview: {
    width: '100%', aspectRatio: 16 / 9, backgroundColor: '#151237',
    borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)',
    justifyContent: 'center', alignItems: 'center', marginBottom: 24,
  },
  avatar: {
    width: 72, height: 72, borderRadius: 36, backgroundColor: '#06b6d4',
    justifyContent: 'center', alignItems: 'center', marginBottom: 12,
  },
  avatarText: { fontSize: 28, fontWeight: 'bold', color: '#fff' },
  nameLabel: { fontSize: 14, color: '#9ca3af' },
  actions: { width: '100%', gap: 12 },
});
