// ============================================================
// AVI Meet — Express & Socket.io Server Entry Point
// ============================================================

import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import { env } from './config/env';
import healthRoutes from './routes/health.routes';
import meetingRoutes from './routes/meeting.routes';

const app = express();
const server = http.createServer(app);

// CORS — only allow requests from the web client
app.use(
  cors({
    origin: env.CLIENT_URL,
    credentials: true,
  })
);

// Parse JSON request bodies
app.use(express.json());

// ── Routes ──────────────────────────────────────────────────
app.use(healthRoutes);
app.use('/api/meetings', meetingRoutes);

// ── 404 Handler ─────────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// ── Socket.io WebRTC Signaling ──────────────────────────────
const io = new Server(server, {
  cors: {
    origin: '*', // Allow connections from any frontend (local/ngrok)
    methods: ['GET', 'POST'],
  },
});

const roomStates: { [roomName: string]: { areGuestsMuted: boolean } } = {};

io.on('connection', (socket) => {
  console.log(`🔌 Socket connected: ${socket.id}`);

  // When a user joins a meeting room
  socket.on('join-room', ({ roomName, displayName, participantId }) => {
    socket.join(roomName);
    console.log(`👥 User "${displayName}" (${socket.id}) joined room: ${roomName}`);

    // Broadcast to others in the room that a new user connected
    socket.to(roomName).emit('user-connected', {
      userId: socket.id,
      displayName,
      participantId,
    });

    // If mute lock is active, force mute this late joinee immediately
    const roomState = roomStates[roomName];
    if (roomState && roomState.areGuestsMuted) {
      socket.emit('force-mute');
    }
  });

  // Relay WebRTC Offer
  socket.on('webrtc-offer', ({ target, offer, displayName, participantId }) => {
    io.to(target).emit('webrtc-offer', {
      sender: socket.id,
      offer,
      displayName,
      participantId,
    });
  });

  // Relay WebRTC Answer
  socket.on('webrtc-answer', ({ target, answer, displayName, participantId }) => {
    io.to(target).emit('webrtc-answer', {
      sender: socket.id,
      answer,
      displayName,
      participantId,
    });
  });

  // Relay WebRTC ICE Candidate
  socket.on('webrtc-candidate', ({ target, candidate }) => {
    io.to(target).emit('webrtc-candidate', {
      sender: socket.id,
      candidate,
    });
  });

  // ── Screen Share Approvals ──────────────────────────────────
  socket.on('request-screen-share', ({ roomName, displayName }) => {
    // Broadcast to everyone in the room (only the host UI will respond to this)
    socket.to(roomName).emit('screen-share-request', {
      requesterId: socket.id,
      displayName,
    });
  });

  socket.on('approve-screen-share', ({ target }) => {
    io.to(target).emit('screen-share-approved');
  });

  socket.on('decline-screen-share', ({ target }) => {
    io.to(target).emit('screen-share-declined');
  });

  // ── Interactive Features (Raise Hand, Reactions, Mute All) ──
  socket.on('raise-hand', ({ roomName }) => {
    io.in(roomName).emit('user-raised-hand', { userId: socket.id });
  });

  socket.on('lower-hand', ({ roomName }) => {
    io.in(roomName).emit('user-lowered-hand', { userId: socket.id });
  });

  socket.on('send-reaction', ({ roomName, emoji }) => {
    io.in(roomName).emit('user-reaction', {
      userId: socket.id,
      emoji,
      timestamp: Date.now(),
    });
  });

  socket.on('send-chat-message', ({ roomName, message, senderName, targetUserId, targetName }) => {
    const payload = {
      id: Math.random().toString(36).substring(2, 9),
      userId: socket.id,
      senderName,
      message,
      timestamp: Date.now(),
      isPrivate: !!targetUserId,
      targetUserId,
      targetName,
    };

    if (targetUserId) {
      io.to(targetUserId).emit('receive-chat-message', payload);
      socket.emit('receive-chat-message', payload);
    } else {
      io.in(roomName).emit('receive-chat-message', payload);
    }
  });

  socket.on('mute-all-guests', ({ roomName }) => {
    if (!roomStates[roomName]) {
      roomStates[roomName] = { areGuestsMuted: false };
    }
    roomStates[roomName].areGuestsMuted = true;
    // Broadcast to everyone in the room except the sender
    socket.to(roomName).emit('force-mute');
  });

  socket.on('unmute-all-guests', ({ roomName }) => {
    if (!roomStates[roomName]) {
      roomStates[roomName] = { areGuestsMuted: false };
    }
    roomStates[roomName].areGuestsMuted = false;
    // Broadcast to everyone in the room except the sender
    socket.to(roomName).emit('force-unmute');
  });

  socket.on('mute-status-changed', ({ roomName, isMuted }) => {
    socket.to(roomName).emit('user-mute-status-changed', {
      userId: socket.id,
      isMuted,
    });
  });

  socket.on('video-status-changed', ({ roomName, isVideoOff }) => {
    socket.to(roomName).emit('user-video-status-changed', {
      userId: socket.id,
      isVideoOff,
    });
  });

  socket.on('speaking-status-changed', ({ roomName, isSpeaking }) => {
    socket.to(roomName).emit('user-speaking-changed', {
      userId: socket.id,
      isSpeaking,
    });
  });

  socket.on('force-camera-off', ({ target }) => {
    io.to(target).emit('force-camera-off');
  });

  socket.on('start-recording', ({ roomName }) => {
    socket.to(roomName).emit('meeting-recording-started');
  });

  socket.on('stop-recording', ({ roomName }) => {
    socket.to(roomName).emit('meeting-recording-stopped');
  });

  // When a user explicitly leaves the room
  socket.on('leave-room', ({ roomName }) => {
    socket.leave(roomName);
    socket.to(roomName).emit('user-disconnected', {
      userId: socket.id,
    });
  });

  // When host disbands the meeting room
  socket.on('disband-room', ({ roomName }) => {
    io.in(roomName).emit('room-disbanded');
  });

  // When a user leaves or disconnects
  socket.on('disconnecting', () => {
    socket.rooms.forEach((room) => {
      if (room !== socket.id) {
        socket.to(room).emit('user-disconnected', {
          userId: socket.id,
        });
      }
    });
  });

  socket.on('disconnect', () => {
    console.log(`🔌 Socket disconnected: ${socket.id}`);
  });
});

// ── Start Server ────────────────────────────────────────────
const PORT = parseInt(env.PORT, 10);

server.listen(PORT, () => {
  console.log('');
  console.log('🚀 ═══════════════════════════════════════════');
  console.log(`   AVI Meet P2P Server running on port ${PORT}`);
  console.log(`   Health:    http://localhost:${PORT}/health`);
  console.log(`   Client:    ${env.CLIENT_URL}`);
  console.log('   LiveKit:   [DISABLED - CUSTOM P2P ENABLED]');
  console.log('   WebRTC:    Socket.io signaling active');
  console.log('═══════════════════════════════════════════════');
  console.log('');
});

export default app;
