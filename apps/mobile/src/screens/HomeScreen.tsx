// ============================================================
// AVI Meet Mobile — Home Screen (Scaffold)
// ============================================================

import React, { useState } from 'react';
import { View, Text, StyleSheet, SafeAreaView } from 'react-native';
import AppButton from '../components/AppButton';
import AppInput from '../components/AppInput';

interface Props {
  onNavigate: (screen: string, params?: any) => void;
}

export default function HomeScreen({ onNavigate }: Props) {
  const [displayName, setDisplayName] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [mode, setMode] = useState<'home' | 'join'>('home');

  const handleCreate = () => {
    if (!displayName.trim()) return;
    // In real app, call API to create meeting
    onNavigate('lobby', { roomName: 'demo-room', displayName: displayName.trim() });
  };

  const handleJoin = () => {
    if (!displayName.trim() || !roomCode.trim()) return;
    onNavigate('lobby', { roomName: roomCode.trim(), displayName: displayName.trim() });
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.logo}>A</Text>
        <Text style={styles.title}>AVI Meet</Text>
        <Text style={styles.subtitle}>Secure self-hosted video meetings</Text>

        {mode === 'home' ? (
          <View style={styles.actions}>
            <AppInput
              placeholder="Your Display Name"
              value={displayName}
              onChangeText={setDisplayName}
            />
            <AppButton title="Create New Meeting" onPress={handleCreate} />
            <AppButton title="Join Meeting" variant="secondary" onPress={() => setMode('join')} />
          </View>
        ) : (
          <View style={styles.actions}>
            <AppInput
              placeholder="Room Code"
              value={roomCode}
              onChangeText={setRoomCode}
            />
            <AppButton title="Join" onPress={handleJoin} />
            <AppButton title="Back" variant="secondary" onPress={() => setMode('home')} />
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0c0a20' },
  content: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  logo: {
    width: 72, height: 72, borderRadius: 16, backgroundColor: '#06b6d4',
    textAlign: 'center', lineHeight: 72, fontSize: 36, fontWeight: 'bold', color: '#fff',
    overflow: 'hidden', marginBottom: 16,
  },
  title: { fontSize: 32, fontWeight: 'bold', color: '#22d3ee', marginBottom: 8 },
  subtitle: { fontSize: 16, color: '#9ca3af', marginBottom: 32 },
  actions: { width: '100%', gap: 12 },
});
