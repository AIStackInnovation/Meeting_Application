// ============================================================
// AVI Meet — Mobile App Entry Point (Scaffold)
// This is a scaffold. LiveKit video requires Expo dev build.
// ============================================================

import React, { useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import HomeScreen from './src/screens/HomeScreen';
import MeetingLobbyScreen from './src/screens/MeetingLobbyScreen';
import MeetingRoomScreen from './src/screens/MeetingRoomScreen';

// Simple screen navigation (replace with React Navigation later)
type Screen = 'home' | 'lobby' | 'room';

export default function App() {
  const [screen, setScreen] = useState<Screen>('home');
  const [roomName, setRoomName] = useState('');
  const [displayName, setDisplayName] = useState('');

  const navigateTo = (s: Screen, params?: { roomName?: string; displayName?: string }) => {
    if (params?.roomName) setRoomName(params.roomName);
    if (params?.displayName) setDisplayName(params.displayName);
    setScreen(s);
  };

  return (
    <>
      <StatusBar style="light" />
      {screen === 'home' && <HomeScreen onNavigate={navigateTo} />}
      {screen === 'lobby' && (
        <MeetingLobbyScreen
          roomName={roomName}
          displayName={displayName}
          onNavigate={navigateTo}
        />
      )}
      {screen === 'room' && (
        <MeetingRoomScreen
          roomName={roomName}
          displayName={displayName}
          onNavigate={navigateTo}
        />
      )}
    </>
  );
}
