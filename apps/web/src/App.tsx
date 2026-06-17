// ============================================================
// AVI Meet — App Root
// Sets up routing and global layout.
// ============================================================

import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Navbar from './components/Navbar';
import HomePage from './routes/HomePage';
import MeetingLobbyPage from './routes/MeetingLobbyPage';
import MeetingRoomPage from './routes/MeetingRoomPage';

export default function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen flex flex-col bg-navy-950">
        <Navbar />

        <Routes>
          {/* Home — create or join meeting */}
          <Route path="/" element={<HomePage />} />

          {/* Meeting lobby — pre-join screen */}
          <Route path="/meeting/:roomName" element={<MeetingLobbyPage />} />

          {/* Meeting room — active video call */}
          <Route path="/room/:roomName" element={<MeetingRoomPage />} />

          {/* 404 fallback */}
          <Route
            path="*"
            element={
              <div className="flex-1 flex items-center justify-center">
                <div className="text-center space-y-4">
                  <h1 className="text-4xl font-bold gradient-text">404</h1>
                  <p className="text-gray-400">Page not found</p>
                  <a href="/" className="text-cyan-400 hover:underline text-sm">
                    ← Back to Home
                  </a>
                </div>
              </div>
            }
          />
        </Routes>
      </div>
    </BrowserRouter>
  );
}
