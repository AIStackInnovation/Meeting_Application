// ============================================================
// AVI Meet — Meeting Room Page (Custom WebRTC & Socket.io)
// ============================================================

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { io, Socket } from 'socket.io-client';
import { db } from '../services/firebase';
import { useAuth } from '../components/AuthContext';
import { collection, addDoc, doc, updateDoc, query, where, onSnapshot, getDocs, limit, serverTimestamp } from 'firebase/firestore';

interface LocationState {
  displayName?: string;
  title?: string;
}

interface RemoteParticipant {
  id: string;
  participantId: string;
  displayName: string;
  stream: MediaStream;
}

// Google public STUN servers for WebRTC ICE gathering
const rtcConfig: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

// ── Shared Video Components ─────────────────────────────────
// Defined outside to prevent re-mounting on every render
const LocalVideoElement = ({ stream, isMuted, onSpeakingChange }: { stream: MediaStream | null; isMuted: boolean; onSpeakingChange?: (isSpeaking: boolean) => void }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (videoRef.current && stream) {
      if (videoRef.current.srcObject !== stream) {
        videoRef.current.srcObject = stream;
      }
    }
  }, [stream]);

  useEffect(() => {
    if (isMuted || !stream || !onSpeakingChange) {
      onSpeakingChange?.(false);
      return;
    }

    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length === 0) {
      onSpeakingChange(false);
      return;
    }

    let audioContext: AudioContext | null = null;
    let source: MediaStreamAudioSourceNode | null = null;
    let analyser: AnalyserNode | null = null;
    let animationFrameId: number;

    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      audioContext = new AudioContextClass();
      source = audioContext.createMediaStreamSource(stream);
      analyser = audioContext.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);

      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);

      let silentCounter = 0;
      let lastSpeaking = false;

      const checkVolume = () => {
        if (!analyser) return;

        const audioTracks = stream.getAudioTracks();
        const track = audioTracks[0];
        if (!track || !track.enabled || track.muted) {
          if (lastSpeaking) {
            lastSpeaking = false;
            onSpeakingChange(false);
          }
          animationFrameId = requestAnimationFrame(checkVolume);
          return;
        }

        analyser.getByteFrequencyData(dataArray);

        let total = 0;
        for (let i = 0; i < bufferLength; i++) {
          total += dataArray[i];
        }
        const average = total / bufferLength;

        const threshold = 6; // low threshold for high sensitivity
        if (average > threshold) {
          silentCounter = 0;
          if (!lastSpeaking) {
            lastSpeaking = true;
            onSpeakingChange(true);
          }
        } else {
          silentCounter++;
          if (silentCounter > 3) { // instant off after ~50ms of silence
            if (lastSpeaking) {
              lastSpeaking = false;
              onSpeakingChange(false);
            }
          }
        }

        animationFrameId = requestAnimationFrame(checkVolume);
      };

      checkVolume();
    } catch (err) {
      console.warn("Could not create AudioContext for speaking detection", err);
    }

    return () => {
      cancelAnimationFrame(animationFrameId);
      if (source) source.disconnect();
      if (analyser) analyser.disconnect();
      if (audioContext && audioContext.state !== 'closed') {
        audioContext.close();
      }
    };
  }, [stream, isMuted, onSpeakingChange]);

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted // Always mute local video
      className="w-full h-full object-cover rounded-xl -scale-x-100"
    />
  );
};

const RemoteVideoElement = ({ stream, isMuted }: { stream: MediaStream; isMuted: boolean }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (videoRef.current && stream) {
      if (videoRef.current.srcObject !== stream) {
        videoRef.current.srcObject = stream;
      }
    }
  }, [stream]);

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted={isMuted}
      className="w-full h-full object-cover rounded-xl"
    />
  );
};

export default function MeetingRoomPage() {
  const { roomName } = useParams<{ roomName: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const state = (location.state as LocationState) || {};

  const sessionDisplayName = sessionStorage.getItem('meet_display_name');
  const isAdmitted = sessionStorage.getItem(`admitted_${roomName}`) === 'true';

  const displayName = state.displayName || sessionDisplayName || 'Guest';
  const title = state.title || 'Meeting';

  // ── States ──────────────────────────────────────────────────
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((current) => (current === msg ? null : current));
    }, 2500);
  }, []);

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteParticipants, setRemoteParticipants] = useState<RemoteParticipant[]>([]);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [error, setError] = useState('');
  const [isConnecting, setIsConnecting] = useState(true);
  const [pinnedParticipantId, setPinnedParticipantId] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [isConfirmLeaveOpen, setIsConfirmLeaveOpen] = useState(false);

  // Speaking state tracker
  const [speakingParticipants, setSpeakingParticipants] = useState<{ [key: string]: boolean }>({});
  const [mutedParticipants, setMutedParticipants] = useState<{ [userId: string]: boolean }>({});
  const [videoOffParticipants, setVideoOffParticipants] = useState<{ [userId: string]: boolean }>({});

  const getInitials = (name: string) => {
    if (!name) return '?';
    const cleanName = name.replace(/\s*\(You\)\s*$/, '').trim();
    const parts = cleanName.split(/\s+/);
    if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
    return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
  };

  const handleSpeakingChange = useCallback((id: string, speaking: boolean) => {
    setSpeakingParticipants((prev) => {
      if (prev[id] === speaking) return prev;
      return { ...prev, [id]: speaking };
    });
    if (id === 'local') {
      socketRef.current?.emit('speaking-status-changed', { roomName, isSpeaking: speaking });
    }
  }, [roomName]);
  
  // Screen Share Request states
  const [screenShareStatus, setScreenShareStatus] = useState<'idle' | 'requesting'>('idle');
  const [screenShareRequests, setScreenShareRequests] = useState<{ requesterId: string; displayName: string }[]>([]);

  // Interactive features states
  const [raisedHands, setRaisedHands] = useState<string[]>([]);
  const [activeReactions, setActiveReactions] = useState<{ id: string; userId: string; emoji: string; timestamp: number }[]>([]);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);

  // Host admission states
  const [hostId, setHostId] = useState<string | null>(null);
  const [waitingRequests, setWaitingRequests] = useState<any[]>([]);
  const [isWaitingRoomOpen, setIsWaitingRoomOpen] = useState(false);

  // Chat states
  const [messages, setMessages] = useState<{
    id: string;
    userId: string;
    senderName: string;
    message: string;
    timestamp: number;
    isPrivate?: boolean;
    targetUserId?: string;
    targetName?: string;
  }[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [selectedRecipientId, setSelectedRecipientId] = useState<string>('everyone');

  // Recording states
  const [isRecordingActive, setIsRecordingActive] = useState(false);
  const [isHostRecording, setIsHostRecording] = useState(false);

  // Mute Lock states
  const [isMutedByHost, setIsMutedByHost] = useState(false);
  const [areGuestsMuted, setAreGuestsMuted] = useState(false);

  // Meeting Expiration states
  const [meetingCreatedAt, setMeetingCreatedAt] = useState<Date | null>(null);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);

  // ── Refs for WebRTC tracking ───────────────────────────────
  const socketRef = useRef<Socket | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const pendingScreenStreamRef = useRef<MediaStream | null>(null);
  const peerConnectionsRef = useRef<{ [key: string]: RTCPeerConnection }>({});
  const participantIdRef = useRef<string>('');
  const iceCandidatesQueueRef = useRef<{ [key: string]: RTCIceCandidateInit[] }>({});
  const participantSocketsRef = useRef<{ [participantId: string]: string }>({});
  const chatEndRef = useRef<HTMLDivElement>(null);
  
  // Recording refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordingStreamRef = useRef<MediaStream | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  
  if (!participantIdRef.current) {
    let pid = sessionStorage.getItem('meet_participant_id');
    if (!pid) {
      pid = Math.random().toString(36).substring(2, 11);
      sessionStorage.setItem('meet_participant_id', pid);
    }
    participantIdRef.current = pid;
  }

  const isHost = user && hostId === user.uid;
  const isHostRef = useRef(isHost);
  useEffect(() => {
    isHostRef.current = isHost;
  }, [isHost]);

  // ── Host admission effect ──────────────────────────────────
  useEffect(() => {
    if (roomName) {
      const q = query(
        collection(db, 'meetings'),
        where('roomName', '==', roomName),
        limit(1)
      );
      getDocs(q).then((snapshot) => {
        if (!snapshot.empty) {
          const meetingDoc = snapshot.docs[0].data();
          setHostId(meetingDoc.hostId || null);
          if (meetingDoc.createdAt) {
            setMeetingCreatedAt(meetingDoc.createdAt.toDate());
          } else {
            setMeetingCreatedAt(new Date());
          }
        }
      });
    }
  }, [roomName]);

  useEffect(() => {
    if (!isHost || !roomName) return;

    const q = query(
      collection(db, 'waiting_room'),
      where('roomName', '==', roomName),
      where('status', '==', 'waiting')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const requests: any[] = [];
      snapshot.forEach((doc) => {
        requests.push({ id: doc.id, ...doc.data() });
      });
      console.log('Fetched waiting requests:', requests.length);
      setWaitingRequests(requests);
    }, (error) => {
      console.error('Error fetching waiting requests:', error);
    });

    return () => unsubscribe();
  }, [isHost, roomName]);

  const handleAdmit = async (id: string) => {
    try {
      await updateDoc(doc(db, 'waiting_room', id), {
        status: 'admitted',
      });
    } catch (err) {
      console.error('Error admitting guest:', err);
    }
  };

  const handleDecline = async (id: string) => {
    try {
      await updateDoc(doc(db, 'waiting_room', id), {
        status: 'declined',
      });
    } catch (err) {
      console.error('Error declining guest:', err);
    }
  };

  // ── Prevent Accidental Back Navigation ──────────────────────
  useEffect(() => {
    // Push an initial dummy state into history
    window.history.pushState(null, '', window.location.href);

    const handlePopState = () => {
      // When user clicks back, they pop the dummy state.
      // We immediately push it back to trap them on the page.
      window.history.pushState(null, '', window.location.href);
      // Alert the user
      showToast("Please use the red 'Leave' button at the bottom of the screen to exit the meeting.");
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  // ── Session Logger Effect ──────────────────────────────────
  useEffect(() => {
    if (!roomName || isConnecting) return;

    let docRef: any = null;

    const logJoin = async () => {
      try {
        docRef = await addDoc(collection(db, 'sessions'), {
          roomName,
          participantName: displayName,
          joinedAt: serverTimestamp(),
          status: 'active',
        });
      } catch (err) {
        console.error('Error logging session join:', err);
      }
    };

    logJoin();

    return () => {
      if (docRef) {
        updateDoc(doc(db, 'sessions', docRef.id), {
          status: 'left',
          leftAt: serverTimestamp(),
        }).catch((err) => console.error('Error logging session leave:', err));
      }
    };
  }, [roomName, displayName, isConnecting]);

  // ── WebRTC & Socket Connection ──────────────────────────────
  useEffect(() => {
    let isMounted = true;

    if (!roomName) {
      setError('No room name provided.');
      setIsConnecting(false);
      return;
    }

    if (!state.displayName && !isAdmitted) {
      navigate(`/meeting/${roomName}`);
      return;
    }

    const startMediaAndConnect = async () => {
      try {
        // 1. Get User Media
        const stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });

        if (!isMounted) {
          console.log("🛑 Media acquired after unmount, stopping tracks immediately");
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        setLocalStream(stream);
        localStreamRef.current = stream;

        // 2. Connect to Socket Server (uses current host/ngrok origin automatically)
        const socket = io();
        socketRef.current = socket;

        // 3. Signaling Event Handlers
        socket.on('connect', () => {
          const currentMuteState = localStreamRef.current ? !localStreamRef.current.getAudioTracks()[0]?.enabled : false;
          socket.emit('join-room', { roomName, displayName, participantId: participantIdRef.current, isMuted: currentMuteState, isVideoOff: false });
          setIsConnecting(false);
        });

        // Helper to drain queued ICE candidates
        const drainIceCandidates = (userId: string, pc: RTCPeerConnection) => {
          const queue = iceCandidatesQueueRef.current[userId];
          if (queue && queue.length > 0) {
            console.log(`Draining ${queue.length} queued ICE candidates for ${userId}`);
            queue.forEach((candidate) => {
              pc.addIceCandidate(new RTCIceCandidate(candidate)).catch((err) => {
                console.error('Error adding queued ICE candidate:', err);
              });
            });
            delete iceCandidatesQueueRef.current[userId];
          }
        };

        // Other peer joined: Initiate WebRTC connection
        socket.on('user-connected', async ({ userId, displayName: remoteName, participantId: remotePid, isMuted: remoteMuted, isVideoOff: remoteVideoOff }) => {
          console.log(`👤 User connected: ${remoteName} (${userId}), pid: ${remotePid}, muted: ${remoteMuted}, videoOff: ${remoteVideoOff}`);
          
          if (remotePid === participantIdRef.current) {
            console.log('⚠️ Ignored self-connection loopback');
            return;
          }

          // Clean up old connection for the same participant if any
          const oldSocketId = participantSocketsRef.current[remotePid];
          if (oldSocketId) {
            console.log(`🧹 Cleaning up old connection for participant ${remotePid} (old socket: ${oldSocketId})`);
            if (peerConnectionsRef.current[oldSocketId]) {
              peerConnectionsRef.current[oldSocketId].close();
              delete peerConnectionsRef.current[oldSocketId];
            }
            delete iceCandidatesQueueRef.current[oldSocketId];
            setRemoteParticipants((prev) => prev.filter((p) => p.id !== oldSocketId));
          }

          // Save new mapping
          participantSocketsRef.current[remotePid] = userId;
          setMutedParticipants((prev) => ({ ...prev, [userId]: !!remoteMuted }));
          setVideoOffParticipants((prev) => ({ ...prev, [userId]: !!remoteVideoOff }));

          const pc = createPeerConnection(userId, remoteName, remotePid);
          peerConnectionsRef.current[userId] = pc;

          // Add our local tracks to the connection
          localStreamRef.current?.getTracks().forEach((track) => {
            pc.addTrack(track, localStreamRef.current!);
          });

          // Create Offer
          const currentMuteState = localStreamRef.current ? !localStreamRef.current.getAudioTracks()[0]?.enabled : false;
          const currentVideoOffState = localStreamRef.current ? !localStreamRef.current.getVideoTracks()[0]?.enabled : false;
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socket.emit('webrtc-offer', { target: userId, offer, displayName, participantId: participantIdRef.current, isMuted: currentMuteState, isVideoOff: currentVideoOffState });
        });

        // Received Offer: Set remote and send back Answer
        socket.on('webrtc-offer', async ({ sender, offer, displayName: remoteName, participantId: remotePid, isMuted: remoteMuted, isVideoOff: remoteVideoOff }) => {
          console.log(`📬 Received WebRTC offer from ${sender} (${remoteName}), pid: ${remotePid}, muted: ${remoteMuted}, videoOff: ${remoteVideoOff}`);
          
          if (remotePid === participantIdRef.current) {
            console.log('⚠️ Ignored self-offer loopback');
            return;
          }

          // Clean up old connection for the same participant if any
          const oldSocketId = participantSocketsRef.current[remotePid];
          if (oldSocketId && oldSocketId !== sender) {
            console.log(`🧹 Cleaning up old connection for participant ${remotePid} (old socket: ${oldSocketId})`);
            if (peerConnectionsRef.current[oldSocketId]) {
              peerConnectionsRef.current[oldSocketId].close();
              delete peerConnectionsRef.current[oldSocketId];
            }
            delete iceCandidatesQueueRef.current[oldSocketId];
            setRemoteParticipants((prev) => prev.filter((p) => p.id !== oldSocketId));
          }

          // Save new mapping
          participantSocketsRef.current[remotePid] = sender;
          setMutedParticipants((prev) => ({ ...prev, [sender]: !!remoteMuted }));
          setVideoOffParticipants((prev) => ({ ...prev, [sender]: !!remoteVideoOff }));

          const pc = createPeerConnection(sender, remoteName || 'Guest', remotePid);
          peerConnectionsRef.current[sender] = pc;

          localStreamRef.current?.getTracks().forEach((track) => {
            pc.addTrack(track, localStreamRef.current!);
          });

          await pc.setRemoteDescription(new RTCSessionDescription(offer));
          
          // Drain queued candidates
          drainIceCandidates(sender, pc);

          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          const currentMuteState = localStreamRef.current ? !localStreamRef.current.getAudioTracks()[0]?.enabled : false;
          const currentVideoOffState = localStreamRef.current ? !localStreamRef.current.getVideoTracks()[0]?.enabled : false;
          socket.emit('webrtc-answer', { target: sender, answer, displayName, participantId: participantIdRef.current, isMuted: currentMuteState, isVideoOff: currentVideoOffState });
        });

        // Received Answer: Finalize connection description
        socket.on('webrtc-answer', async ({ sender, answer, displayName: remoteName, participantId: remotePid, isMuted: remoteMuted, isVideoOff: remoteVideoOff }) => {
          console.log(`📬 Received WebRTC answer from ${sender}, pid: ${remotePid}, muted: ${remoteMuted}, videoOff: ${remoteVideoOff}`);
          
          if (remotePid === participantIdRef.current) {
            return;
          }

          const pc = peerConnectionsRef.current[sender];
          if (pc) {
            await pc.setRemoteDescription(new RTCSessionDescription(answer));
            // Drain queued candidates
            drainIceCandidates(sender, pc);
          }
          setMutedParticipants((prev) => ({ ...prev, [sender]: !!remoteMuted }));
          setVideoOffParticipants((prev) => ({ ...prev, [sender]: !!remoteVideoOff }));
          if (remoteName) {
            setRemoteParticipants((prev) =>
              prev.map((p) => (p.participantId === remotePid ? { ...p, displayName: remoteName } : p))
            );
          }
        });

        // Received ICE Candidate: Add to the peer connection
        socket.on('webrtc-candidate', async ({ sender, candidate }) => {
          const pc = peerConnectionsRef.current[sender];
          if (pc && pc.remoteDescription) {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(candidate));
            } catch (e) {
              console.error('Error adding ICE candidate directly:', e);
            }
          } else {
            if (!iceCandidatesQueueRef.current[sender]) {
              iceCandidatesQueueRef.current[sender] = [];
            }
            iceCandidatesQueueRef.current[sender].push(candidate);
          }
        });

        // Peer Disconnected: Clean up resources
        socket.on('user-disconnected', ({ userId }) => {
          console.log(`🔌 User disconnected: ${userId}`);
          const pc = peerConnectionsRef.current[userId];
          if (pc) {
            pc.close();
            delete peerConnectionsRef.current[userId];
          }
          
          // Find and clean up participant socket mapping
          let foundPid: string | null = null;
          for (const [pid, sid] of Object.entries(participantSocketsRef.current)) {
            if (sid === userId) {
              foundPid = pid;
              break;
            }
          }
          if (foundPid) {
            delete participantSocketsRef.current[foundPid];
          }
          delete iceCandidatesQueueRef.current[userId];

          setRemoteParticipants((prev) => prev.filter((p) => p.id !== userId));
          setMutedParticipants((prev) => {
            const next = { ...prev };
            delete next[userId];
            return next;
          });
          setSpeakingParticipants((prev) => {
            const next = { ...prev };
            delete next[userId];
            return next;
          });
          setVideoOffParticipants((prev) => {
            const next = { ...prev };
            delete next[userId];
            return next;
          });
        });

        // Screen Share Requests (Host receives this)
        socket.on('screen-share-request', ({ requesterId, displayName: reqName }) => {
          setScreenShareRequests((prev) => [...prev, { requesterId, displayName: reqName }]);
        });

        // Screen Share Approved (Guest receives this)
        socket.on('screen-share-approved', () => {
          setScreenShareStatus('idle');
          if (pendingScreenStreamRef.current) {
            publishScreenShare(pendingScreenStreamRef.current);
            pendingScreenStreamRef.current = null;
          }
        });

        socket.on('screen-share-declined', () => {
          setScreenShareStatus('idle');
          showToast('The host declined your screen share request.');
          if (pendingScreenStreamRef.current) {
            pendingScreenStreamRef.current.getTracks().forEach((t) => t.stop());
            pendingScreenStreamRef.current = null;
          }
        });

        // ── Interactive Features ──
        socket.on('user-raised-hand', ({ userId }) => {
          setRaisedHands((prev) => Array.from(new Set([...prev, userId])));
        });

        socket.on('user-lowered-hand', ({ userId }) => {
          setRaisedHands((prev) => prev.filter((id) => id !== userId));
        });

        socket.on('user-reaction', (reaction) => {
          reaction.id = Math.random().toString(36).substring(2, 9);
          setActiveReactions((prev) => [...prev, reaction]);
        });

        socket.on('force-mute', () => {
          // If we are not the host, forcefully mute the mic
          if (localStreamRef.current && !isHostRef.current) {
            const audioTrack = localStreamRef.current.getAudioTracks()[0];
            if (audioTrack) {
              audioTrack.enabled = false;
              setIsMuted(true);
              socketRef.current?.emit('mute-status-changed', { roomName, isMuted: true });
            }
            setIsMutedByHost(true);
            showToast("The host/admin has muted everyone.");
          }
        });

        socket.on('force-unmute', () => {
          if (!isHostRef.current) {
            setIsMutedByHost(false);
            showToast("The host/admin has allowed everyone to unmute.");
          }
        });

        socket.on('force-camera-off', () => {
          // Forcefully turn off the camera
          if (localStreamRef.current && !isHostRef.current) {
            const videoTrack = localStreamRef.current.getVideoTracks()[0];
            if (videoTrack && videoTrack.enabled) {
              videoTrack.enabled = false;
              setIsVideoOff(true);
              socketRef.current?.emit('video-status-changed', { roomName, isVideoOff: true });
            }
          }
        });

        socket.on('meeting-recording-started', () => {
          setIsRecordingActive(true);
        });

         socket.on('meeting-recording-stopped', () => {
          setIsRecordingActive(false);
        });

        socket.on('room-disbanded', () => {
          showToast('The host has ended the meeting.');
          setTimeout(() => {
            handleLeave();
          }, 2000);
        });

        socket.on('receive-chat-message', (data) => {
          setMessages((prev) => [...prev, data]);
          setIsChatOpen((isOpen) => {
            if (!isOpen) {
              setUnreadCount((c) => c + 1);
            }
            return isOpen;
          });
        });

        socket.on('user-mute-status-changed', ({ userId, isMuted }) => {
          setMutedParticipants((prev) => ({
            ...prev,
            [userId]: isMuted,
          }));
        });

        socket.on('user-speaking-changed', ({ userId, isSpeaking }) => {
          setSpeakingParticipants((prev) => {
            if (prev[userId] === isSpeaking) return prev;
            return { ...prev, [userId]: isSpeaking };
          });
        });

        socket.on('user-video-status-changed', ({ userId, isVideoOff }) => {
          setVideoOffParticipants((prev) => ({
            ...prev,
            [userId]: isVideoOff,
          }));
        });

      } catch (err: any) {
        console.error('Failed to access media device or connect:', err);
        setError('Could not access camera/microphone. Make sure they are not in use and that you allowed permissions.');
        setIsConnecting(false);
      }
    };

    startMediaAndConnect();

    // Clean up on component unmount
    return () => {
      isMounted = false;
      // Stop tracks
      localStreamRef.current?.getTracks().forEach((track) => track.stop());
      screenStreamRef.current?.getTracks().forEach((track) => track.stop());

      // Close peer connections
      Object.values(peerConnectionsRef.current).forEach((pc) => pc.close());
      peerConnectionsRef.current = {};

      // Stop recording tracks
      recordingStreamRef.current?.getTracks().forEach((track) => track.stop());

      // Disconnect socket
      if (socketRef.current) {
        socketRef.current.disconnect();
      }
    };
  }, [roomName, displayName, navigate, state.displayName]);

  // ── Reaction Cleanup Effect ─────────────────────────────────
  useEffect(() => {
    if (activeReactions.length === 0) return;
    const interval = setInterval(() => {
      const now = Date.now();
      setActiveReactions((prev) => prev.filter((r) => now - r.timestamp < 3000));
    }, 1000);
    return () => clearInterval(interval);
  }, [activeReactions]);

  // ── WebRTC Peer Helper ──────────────────────────────────────
  const createPeerConnection = (userId: string, remoteName: string, remotePid: string): RTCPeerConnection => {
    const pc = new RTCPeerConnection(rtcConfig);

    // Relay gathered ICE candidates to peer
    pc.onicecandidate = (event) => {
      if (event.candidate && socketRef.current) {
        socketRef.current.emit('webrtc-candidate', {
          target: userId,
          candidate: event.candidate,
        });
      }
    };

    // Render remote tracks
    pc.ontrack = (event) => {
      console.log(`🎥 Received remote track from ${userId}`);
      setRemoteParticipants((prev) => {
        // If participant already exists in state, update stream
        const exists = prev.find((p) => p.participantId === remotePid);
        if (exists) {
          return prev.map((p) => (p.participantId === remotePid ? { ...p, id: userId, stream: event.streams[0] } : p));
        }
        return [...prev, { id: userId, participantId: remotePid, displayName: remoteName, stream: event.streams[0] }];
      });
    };

    return pc;
  };

  // Auto-scroll chat to bottom
  useEffect(() => {
    if (isChatOpen) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isChatOpen]);

  // Reset selectedRecipientId if target leaves
  useEffect(() => {
    if (selectedRecipientId !== 'everyone' && !remoteParticipants.some(p => p.id === selectedRecipientId)) {
      setSelectedRecipientId('everyone');
    }
  }, [remoteParticipants, selectedRecipientId]);

  const sendChatMessage = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!chatInput.trim() || !socketRef.current || !roomName) return;

    const targetUserId = selectedRecipientId !== 'everyone' ? selectedRecipientId : undefined;
    const targetName = targetUserId
      ? remoteParticipants.find((p) => p.id === targetUserId)?.displayName
      : undefined;

    socketRef.current.emit('send-chat-message', {
      roomName,
      message: chatInput,
      senderName: displayName,
      targetUserId,
      targetName,
    });
    setChatInput('');
  };

  const toggleChat = () => {
    setIsChatOpen((prev) => {
      const next = !prev;
      if (next) {
        setIsWaitingRoomOpen(false); // Close host panel
        setUnreadCount(0); // Reset unread count
      }
      return next;
    });
  };

  const startMeetingRecording = async () => {
    if (!isHost || isHostRecording) return;
    recordedChunksRef.current = [];

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: "browser" },
        audio: { echoCancellation: true }
      });

      recordingStreamRef.current = stream;

      stream.getVideoTracks()[0].onended = () => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      };

      let options = { mimeType: 'video/webm;codecs=vp9,opus' };
      if (!MediaRecorder.isTypeSupported(options.mimeType)) {
        options = { mimeType: 'video/webm;codecs=vp8,opus' };
      }
      if (!MediaRecorder.isTypeSupported(options.mimeType)) {
        options = { mimeType: 'video/webm' };
      }

      const recorder = new MediaRecorder(stream, options);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordedChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = url;
        a.download = `avi-meet-recording-${roomName || 'meeting'}-${Date.now()}.webm`;
        document.body.appendChild(a);
        a.click();
        
        setTimeout(() => {
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
        }, 100);

        if (recordingStreamRef.current) {
          recordingStreamRef.current.getTracks().forEach((track) => track.stop());
          recordingStreamRef.current = null;
        }

        setIsHostRecording(false);
        setIsRecordingActive(false);
        socketRef.current?.emit('stop-recording', { roomName });
      };

      recorder.start(1000);
      setIsHostRecording(true);
      setIsRecordingActive(true);
      socketRef.current?.emit('start-recording', { roomName });

    } catch (err) {
      console.error('Error starting meeting recording:', err);
      showToast('Could not start recording. Make sure you granted screen/audio permissions.');
    }
  };

  const stopMeetingRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleLeave = () => {
    // Clear admitted flag so they don't auto-rejoin if they press back later
    sessionStorage.removeItem(`admitted_${roomName}`);
    // Navigate directly to home page, React's unmount will handle resource cleanup
    navigate('/', { replace: true });
  };

  // ── Meeting Expiration Timer ────────────────────────────────
  useEffect(() => {
    if (!meetingCreatedAt) return;

    const expiresAt = meetingCreatedAt.getTime() + 3 * 60 * 60 * 1000; // 3 hours

    const interval = setInterval(() => {
      const remaining = expiresAt - Date.now();
      if (remaining <= 0) {
        clearInterval(interval);
        alert('This meeting has expired (3 hour limit reached).');
        handleLeave();
      } else {
        setTimeLeft(remaining);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [meetingCreatedAt]);

  const formatTimeLeft = (ms: number) => {
    const totalSeconds = Math.floor(ms / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  };

  // ── Mute/Video Controls ─────────────────────────────────────
  const toggleMute = () => {
    if (isMutedByHost && !isHost) {
      showToast("You have been muted by the host and cannot unmute yourself.");
      return;
    }
    if (localStreamRef.current) {
      const audioTrack = localStreamRef.current.getAudioTracks()[0];
      if (audioTrack) {
        const nextEnabled = !audioTrack.enabled;
        audioTrack.enabled = nextEnabled;
        setIsMuted(!nextEnabled);
        socketRef.current?.emit('mute-status-changed', { roomName, isMuted: !nextEnabled });
      }
    }
  };

  const toggleVideo = () => {
    if (localStreamRef.current) {
      const videoTrack = localStreamRef.current.getVideoTracks()[0];
      if (videoTrack) {
        const nextEnabled = !videoTrack.enabled;
        videoTrack.enabled = nextEnabled;
        setIsVideoOff(!nextEnabled);
        socketRef.current?.emit('video-status-changed', { roomName, isVideoOff: !nextEnabled });
      }
    }
  };

  const flipCamera = async () => {
    if (isScreenSharing || isVideoOff) return;
    const newMode = facingMode === 'user' ? 'environment' : 'user';
    
    try {
      const constraints: MediaStreamConstraints = {
        video: { facingMode: { ideal: newMode } },
        audio: false,
      };
      
      const newStream = await navigator.mediaDevices.getUserMedia(constraints);
      const newTrack = newStream.getVideoTracks()[0];
      
      if (!newTrack) {
        throw new Error('No video track found in new stream');
      }

      if (localStreamRef.current) {
        const oldTrack = localStreamRef.current.getVideoTracks()[0];
        if (oldTrack) {
          oldTrack.stop();
          localStreamRef.current.removeTrack(oldTrack);
        }
        localStreamRef.current.addTrack(newTrack);
        
        // Update local stream state reference to trigger component update
        setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
      }

      // Replace track in peer connections
      Object.values(peerConnectionsRef.current).forEach((pc) => {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) {
          sender.replaceTrack(newTrack);
        }
      });

      setFacingMode(newMode);
    } catch (err) {
      console.error('Failed to flip camera:', err);
      // Fallback
      try {
        const fallbackStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        const fallbackTrack = fallbackStream.getVideoTracks()[0];
        if (fallbackTrack && localStreamRef.current) {
          const oldTrack = localStreamRef.current.getVideoTracks()[0];
          if (oldTrack) {
            oldTrack.stop();
            localStreamRef.current.removeTrack(oldTrack);
          }
          localStreamRef.current.addTrack(fallbackTrack);
          setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
          
          Object.values(peerConnectionsRef.current).forEach((pc) => {
            const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
            if (sender) {
              sender.replaceTrack(fallbackTrack);
            }
          });
        }
      } catch (fallbackErr) {
        console.error('Fallback camera acquisition failed:', fallbackErr);
        alert('Could not switch camera. Please check your device settings.');
      }
    }
  };

  // ── Screen Share ───────────────────────────────────────────
  const publishScreenShare = (stream: MediaStream) => {
    screenStreamRef.current = stream;
    const screenTrack = stream.getVideoTracks()[0];

    // Replace track in peer connections
    Object.values(peerConnectionsRef.current).forEach((pc) => {
      const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
      if (sender) {
        sender.replaceTrack(screenTrack);
      }
    });

    // Update local stream state
    if (localStreamRef.current) {
      const oldTrack = localStreamRef.current.getVideoTracks()[0];
      if (oldTrack) {
        oldTrack.stop();
        localStreamRef.current.removeTrack(oldTrack);
      }
      localStreamRef.current.addTrack(screenTrack);
    }

    // When user stops screen sharing via browser banner
    screenTrack.onended = () => {
      executeStopScreenShare(); // recursive toggle back to camera
    };

    setIsScreenSharing(true);
  };

  const executeStopScreenShare = async () => {
    // Stop Screen Share
    screenStreamRef.current?.getTracks().forEach((track) => track.stop());
    screenStreamRef.current = null;

    // Re-enable camera track
    try {
      const camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facingMode } });
      const newTrack = camStream.getVideoTracks()[0];
      
      // Update local stream state
      if (localStreamRef.current) {
        const oldTrack = localStreamRef.current.getVideoTracks()[0];
        if (oldTrack) {
          oldTrack.stop();
          localStreamRef.current.removeTrack(oldTrack);
        }
        localStreamRef.current.addTrack(newTrack);
      }

      // Replace video track in peer connections
      Object.values(peerConnectionsRef.current).forEach((pc) => {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) {
          sender.replaceTrack(newTrack);
        }
      });

      setIsScreenSharing(false);
    } catch (err) {
      console.error('Error turning camera back on:', err);
    }
  };

  const toggleScreenShare = async () => {
    if (isScreenSharing) {
      executeStopScreenShare();
    } else {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
        showToast("Screen sharing is not supported on this browser or device.");
        return;
      }

      try {
        // MUST get media synchronously on user click for mobile browser security
        const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
        
        if (isHost) {
          publishScreenShare(stream);
        } else {
          // As a guest, hold the stream and request host approval
          pendingScreenStreamRef.current = stream;
          setScreenShareStatus('requesting');
          socketRef.current?.emit('request-screen-share', { roomName, displayName });
        }
      } catch (err) {
        console.error('Failed to get display media:', err);
        showToast("Could not start screen share. Permission denied or unsupported.");
      }
    }
  };

  // Host Action Handlers for Screen Share Requests
  const handleApproveScreenShare = (requesterId: string) => {
    socketRef.current?.emit('approve-screen-share', { target: requesterId });
    setScreenShareRequests((prev) => prev.filter(r => r.requesterId !== requesterId));
  };

  const handleDeclineScreenShare = (requesterId: string) => {
    socketRef.current?.emit('decline-screen-share', { target: requesterId });
    setScreenShareRequests((prev) => prev.filter(r => r.requesterId !== requesterId));
  };

  // ── Interactive Actions ─────────────────────────────────────
  const toggleRaiseHand = () => {
    const isRaised = raisedHands.includes('local');
    if (isRaised) {
      setRaisedHands(prev => prev.filter(id => id !== 'local'));
      socketRef.current?.emit('lower-hand', { roomName });
    } else {
      setRaisedHands(prev => [...prev, 'local']);
      socketRef.current?.emit('raise-hand', { roomName });
    }
  };

  const sendReaction = (emoji: string) => {
    const reaction = { id: Math.random().toString(36).substring(2, 9), userId: 'local', emoji, timestamp: Date.now() };
    setActiveReactions(prev => [...prev, reaction]);
    socketRef.current?.emit('send-reaction', { roomName, emoji });
    setShowEmojiPicker(false);
  };

  const handleMuteAll = () => {
    if (isHost && socketRef.current && roomName) {
      if (areGuestsMuted) {
        socketRef.current.emit('unmute-all-guests', { roomName });
        setAreGuestsMuted(false);
        showToast("Sent unmute command to all guests.");
      } else {
        socketRef.current.emit('mute-all-guests', { roomName });
        setAreGuestsMuted(true);
        showToast("Sent mute lock command to all guests.");
      }
    }
  };

  const handleForceCameraOff = (targetUserId: string) => {
    if (isHost && targetUserId !== 'local') {
      socketRef.current?.emit('force-camera-off', { target: targetUserId });
    }
  };

  const renderParticipantOverlays = (p: typeof remoteParticipants[0] | any) => {
    const isHandRaised = raisedHands.includes(p.id);
    const userReactions = activeReactions.filter(r => r.userId === p.id);
    return (
      <>
        {isHandRaised && (
          <div className="absolute top-3 left-3 w-8 h-8 bg-cyan-600 rounded-full flex items-center justify-center shadow-lg animate-bounce border border-white/20 z-10" title="Hand Raised">
            <span className="text-lg">✋</span>
          </div>
        )}
        {userReactions.map(r => (
          <div key={r.id} className="absolute bottom-12 left-1/2 -translate-x-1/2 text-4xl animate-slide-up z-10 pointer-events-none">
            {r.emoji}
          </div>
        ))}
        {isHost && !p.isLocal && (
           <button
             onClick={() => handleForceCameraOff(p.id)}
             className="absolute top-3 left-14 w-8 h-8 bg-red-500/80 hover:bg-red-500 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity border border-white/10 shadow-lg backdrop-blur-md z-10"
             title="Turn off user's camera"
           >
             <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"/></svg>
           </button>
        )}
      </>
    );
  };

  // Auto-clear pinned user if they leave
  useEffect(() => {
    if (pinnedParticipantId && pinnedParticipantId !== 'local') {
      const exists = remoteParticipants.some((p) => p.id === pinnedParticipantId);
      if (!exists) {
        setPinnedParticipantId(null);
      }
    }
  }, [remoteParticipants, pinnedParticipantId]);

  // ── Refs for Video Rendering ───────────────────────────────
  // Note: Video components have been moved outside MeetingRoomPage to prevent flickering.
  // ── Loading state ──────────────────────────────────────────
  if (isConnecting) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center space-y-4 animate-fade-in">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center animate-pulse">
            <svg className="w-8 h-8 text-white animate-spin" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
          </div>
          <p className="text-gray-400">Entering room and initiating WebRTC...</p>
        </div>
      </div>
    );
  }

  // ── Error state ────────────────────────────────────────────
  if (error) {
    return (
      <div className="flex-1 flex items-center justify-center p-4">
        <div className="glass-card max-w-md w-full p-8 text-center space-y-4 animate-fade-in">
          <div className="w-16 h-16 mx-auto rounded-full bg-red-500/20 flex items-center justify-center">
            <svg className="w-8 h-8 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <h2 className="text-xl font-bold text-white">Connection Error</h2>
          <p className="text-gray-400 text-sm">{error}</p>
          <div className="flex flex-col gap-2 pt-2">
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl text-sm font-medium transition-colors"
            >
              Retry
            </button>
            <button
              onClick={() => navigate('/', { replace: true })}
              className="px-4 py-2 text-gray-400 hover:text-white text-sm transition-colors"
            >
              Back to Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Determine grid columns based on total participants (local + remote)
  const totalUsers = remoteParticipants.length + 1;
  let gridCols = 'grid-cols-1';
  if (totalUsers === 2) gridCols = 'grid-cols-1 sm:grid-cols-2';
  else if (totalUsers >= 3) gridCols = 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3';
  else if (totalUsers >= 5) gridCols = 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4';

  const allParticipants = [
    { id: 'local', isLocal: true, stream: localStream, displayName: `${displayName} (You)`, isVideoOff },
    ...remoteParticipants.map(p => ({ ...p, isLocal: false, isVideoOff: !!videoOffParticipants[p.id] }))
  ];

  const pinnedParticipant = pinnedParticipantId ? allParticipants.find(p => p.id === pinnedParticipantId) : null;
  const gridParticipants = pinnedParticipant ? allParticipants.filter(p => p.id !== pinnedParticipantId) : allParticipants;

  return (
    <div className="flex-1 flex flex-col h-[calc(100vh-4rem)] bg-navy-950 relative overflow-hidden">
      {/* Toast Notifications */}
      {toastMessage && (
        <div className="absolute top-6 left-1/2 -translate-x-1/2 bg-navy-900/95 border border-cyan-500/30 text-white px-5 py-3 rounded-xl shadow-2xl backdrop-blur-xl z-50 flex items-center gap-2.5 animate-fade-in text-sm font-semibold border-l-4 border-l-cyan-500 max-w-[90%] md:max-w-md text-center">
          <span className="text-cyan-400 text-base">💡</span>
          <span>{toastMessage}</span>
        </div>
      )}
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-3 border-b border-white/5 bg-navy-950/80 backdrop-blur-md z-10">
        <div className="flex items-center gap-3">
          <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse" />
          <span className="text-sm font-semibold text-white">{title}</span>
          {timeLeft !== null && (
            <span className={`text-xs ml-2 px-2 py-1 rounded-md font-mono ${timeLeft < 300000 ? 'bg-red-500/20 text-red-400 animate-pulse' : 'bg-white/10 text-gray-300'}`} title="Meeting expires in 3 hours">
              {formatTimeLeft(timeLeft)}
            </span>
          )}
          {isRecordingActive && (
            <div className="flex items-center gap-1.5 ml-4 bg-red-500/20 text-red-400 px-2.5 py-1 rounded-full text-xs font-bold border border-red-500/25 animate-pulse">
              <span className="w-2 h-2 bg-red-500 rounded-full" />
              <span>REC</span>
            </div>
          )}
        </div>
        <span className="text-xs text-gray-400">
          Joined as <span className="text-cyan-400 font-semibold">{displayName}</span>
          {isHost && <span className="ml-2 px-1.5 py-0.5 bg-cyan-500/10 text-cyan-400 rounded text-[10px] font-bold">HOST</span>}
        </span>
      </div>

      {/* Main Container: Video + Waiting Room Drawer */}
      <div className="flex-1 flex overflow-hidden">
        {/* Video Area */}
        <div className="flex-1 m-4 md:m-6 bg-white border border-slate-200 rounded-3xl p-6 overflow-hidden flex flex-col md:flex-row gap-6 relative shadow-sm">
          {pinnedParticipant ? (
            <>
              {/* Pinned Video (Large) */}
              <div className={`flex-1 bg-navy-900 rounded-xl overflow-hidden relative group shadow-2xl transition-all duration-300 ${
                speakingParticipants[pinnedParticipant.id]
                  ? 'ring-4 ring-cyan-500 shadow-lg shadow-cyan-500/25 scale-[1.01]'
                  : 'border border-white/5'
              }`}>
                {pinnedParticipant.isLocal ? (
                  <LocalVideoElement
                    stream={pinnedParticipant.stream}
                    isMuted={isMuted}
                    onSpeakingChange={(speaking) => handleSpeakingChange(pinnedParticipant.id, speaking)}
                  />
                ) : (
                  <RemoteVideoElement stream={pinnedParticipant.stream!} isMuted={!!mutedParticipants[pinnedParticipant.id]} />
                )}
                <div className="absolute bottom-4 left-4 px-3 py-1.5 bg-navy-950/80 rounded-lg text-sm text-white font-medium border border-white/5 backdrop-blur-md">
                  {pinnedParticipant.displayName}
                </div>
                {pinnedParticipant.isVideoOff && (
                  <div className="absolute inset-0 bg-navy-950 flex items-center justify-center rounded-xl z-0">
                    <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-3xl sm:text-4xl font-bold text-white shadow-2xl border border-white/10 select-none">
                      {getInitials(pinnedParticipant.displayName)}
                    </div>
                  </div>
                )}
                {renderParticipantOverlays(pinnedParticipant)}
                {/* Unpin button */}
                <button
                  onClick={() => setPinnedParticipantId(null)}
                  className="absolute top-4 right-4 w-10 h-10 bg-navy-950/80 hover:bg-navy-800 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity border border-white/10 backdrop-blur-md"
                  title="Unpin"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
                  </svg>
                </button>
              </div>

              {/* Other Participants (Sidebar/Row) */}
              <div className="w-full md:w-64 flex md:flex-col gap-4 overflow-x-auto md:overflow-y-auto pb-2 md:pb-0 shrink-0 custom-scrollbar">
                {gridParticipants.map(p => (
                  <div key={p.id} className={`w-48 md:w-full shrink-0 aspect-video bg-navy-900 rounded-xl overflow-hidden relative group transition-all duration-300 ${
                    speakingParticipants[p.id]
                      ? 'ring-4 ring-cyan-500 shadow-lg shadow-cyan-500/25 scale-[1.01]'
                      : 'border border-white/5'
                  }`}>
                    {p.isLocal ? (
                      <LocalVideoElement
                        stream={p.stream}
                        isMuted={isMuted}
                        onSpeakingChange={(speaking) => handleSpeakingChange(p.id, speaking)}
                      />
                    ) : (
                      <RemoteVideoElement stream={p.stream!} isMuted={!!mutedParticipants[p.id]} />
                    )}
                    <div className="absolute bottom-2 left-2 px-2 py-1 bg-navy-950/80 rounded-md text-xs text-white font-medium border border-white/5 truncate max-w-[calc(100%-1rem)] backdrop-blur-md">
                      {p.displayName}
                    </div>
                    {p.isVideoOff && (
                      <div className="absolute inset-0 bg-navy-950 flex items-center justify-center rounded-xl z-0">
                        <div className="w-12 h-12 rounded-full bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-lg font-bold text-white shadow-lg border border-white/10 select-none">
                          {getInitials(p.displayName)}
                        </div>
                      </div>
                    )}
                    {renderParticipantOverlays(p)}
                    {/* Pin button */}
                    <button
                      onClick={() => setPinnedParticipantId(p.id)}
                      className="absolute top-2 right-2 w-8 h-8 bg-navy-950/80 hover:bg-navy-800 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity border border-white/10 backdrop-blur-md"
                      title="Pin to main screen"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 3v3a2 2 0 01-2 2H3m18 0h-3a2 2 0 01-2-2V3m0 18v-3a2 2 0 012-2h3M3 16h3a2 2 0 012 2v3" />
                      </svg>
                    </button>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="flex-1 overflow-y-auto flex items-center justify-center p-2">
              <div className={`grid ${gridCols} gap-4 w-full max-w-6xl`}>
                {gridParticipants.map(p => (
                  <div key={p.id} className={`relative aspect-video bg-navy-900 rounded-xl overflow-hidden group transition-all duration-300 ${
                    speakingParticipants[p.id]
                      ? 'ring-4 ring-cyan-500 shadow-lg shadow-cyan-500/25 scale-[1.01]'
                      : 'border border-white/5'
                  }`}>
                    {p.isLocal ? (
                      <LocalVideoElement
                        stream={p.stream}
                        isMuted={isMuted}
                        onSpeakingChange={(speaking) => handleSpeakingChange(p.id, speaking)}
                      />
                    ) : (
                      <RemoteVideoElement stream={p.stream!} isMuted={!!mutedParticipants[p.id]} />
                    )}
                    <div className="absolute bottom-3 left-3 px-2.5 py-1 bg-navy-950/80 rounded-lg text-xs text-white font-medium border border-white/5 backdrop-blur-md">
                      {p.displayName}
                    </div>
                    {p.isVideoOff && (
                      <div className="absolute inset-0 bg-navy-950 flex items-center justify-center rounded-xl z-0">
                        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-xl sm:text-2xl font-bold text-white shadow-lg border border-white/10 select-none">
                          {getInitials(p.displayName)}
                        </div>
                      </div>
                    )}
                    {renderParticipantOverlays(p)}
                    {/* Pin button */}
                    <button
                      onClick={() => setPinnedParticipantId(p.id)}
                      className="absolute top-3 right-3 w-10 h-10 bg-navy-950/80 hover:bg-navy-800 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity border border-white/10 shadow-lg backdrop-blur-md"
                      title="Pin to main screen"
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 3v3a2 2 0 01-2 2H3m18 0h-3a2 2 0 01-2-2V3m0 18v-3a2 2 0 012-2h3M3 16h3a2 2 0 012 2v3" />
                      </svg>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Host Separate Waiting Room Side Panel */}
        {isHost && isWaitingRoomOpen && (
          <div className="fixed inset-0 md:relative md:inset-auto w-full md:w-80 border-l border-white/10 bg-navy-900/95 backdrop-blur-xl flex flex-col h-full z-50 md:z-20">
            <div className="p-4 border-b border-white/5 flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <svg className="w-4 h-4 text-cyan-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                </svg>
                Host Panel
                {(waitingRequests.length > 0 || screenShareRequests.length > 0) && (
                  <span className="bg-cyan-500 text-navy-950 text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                    {waitingRequests.length + screenShareRequests.length}
                  </span>
                )}
              </h3>
              <button
                onClick={() => setIsWaitingRoomOpen(false)}
                className="text-gray-400 hover:text-white transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="flex-1 p-4 overflow-y-auto space-y-6">
              
              {/* Screen Share Requests */}
              {screenShareRequests.length > 0 && (
                <div className="space-y-3">
                  <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider">Screen Share Requests</h4>
                  {screenShareRequests.map((req, idx) => (
                    <div
                      key={`ss-${idx}`}
                      className="p-4 rounded-xl border border-cyan-500/30 bg-cyan-950/20 space-y-3 flex flex-col"
                    >
                      <div className="flex flex-col text-left">
                        <span className="text-sm font-semibold text-white">{req.displayName}</span>
                        <span className="text-[10px] text-cyan-400 font-bold">Wants to share screen</span>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleApproveScreenShare(req.requesterId)}
                          className="flex-1 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg text-xs font-semibold transition-colors"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => handleDeclineScreenShare(req.requesterId)}
                          className="flex-1 py-1.5 bg-red-500/20 hover:bg-red-500/40 text-red-400 rounded-lg text-xs font-semibold transition-colors"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Raised Hands */}
              {raisedHands.filter(id => id !== 'local').length > 0 && (
                <div className="space-y-3">
                  <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center justify-between">
                    Raised Hands
                    <span className="bg-cyan-500 text-navy-950 px-2 py-0.5 rounded-full text-[10px]">
                      {raisedHands.filter(id => id !== 'local').length}
                    </span>
                  </h4>
                  {raisedHands.filter(id => id !== 'local').map(userId => {
                    const participant = remoteParticipants.find(p => p.id === userId);
                    return participant ? (
                      <div key={`hand-${userId}`} className="p-3 rounded-xl border border-cyan-500/30 bg-cyan-950/20 flex items-center justify-between">
                        <span className="text-sm font-semibold text-white">{participant.displayName}</span>
                        <span className="text-xl animate-bounce">✋</span>
                      </div>
                    ) : null;
                  })}
                </div>
              )}

              {/* Waiting Room Guests */}
              <div className="space-y-3">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider">Waiting Room</h4>
                  <button
                    onClick={handleMuteAll}
                    className={`px-2.5 py-1 rounded-md text-[10px] font-bold uppercase transition-colors ${
                      areGuestsMuted 
                        ? 'bg-green-500/20 hover:bg-green-500/40 text-green-400' 
                        : 'bg-red-500/20 hover:bg-red-500/40 text-red-400'
                    }`}
                    title={areGuestsMuted ? "Allow guests to unmute" : "Mute everyone except you"}
                  >
                    {areGuestsMuted ? "Unmute All Guests" : "Mute All Guests"}
                  </button>
                </div>
                {waitingRequests.length === 0 ? (
                  <div className="text-center py-4 text-gray-500 text-sm">
                    No pending requests to join
                  </div>
                ) : (
                  waitingRequests.map((req) => (
                    <div
                      key={req.id}
                      className="p-4 rounded-xl border border-white/5 bg-navy-950/50 space-y-3 flex flex-col"
                    >
                      <div className="flex flex-col text-left">
                        <span className="text-sm font-semibold text-white">{req.participantName}</span>
                        <span className="text-[10px] text-gray-400">wants to join this call</span>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleAdmit(req.id)}
                          className="flex-1 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg text-xs font-semibold transition-colors"
                        >
                          Admit
                        </button>
                        <button
                          onClick={() => handleDecline(req.id)}
                          className="flex-1 py-1.5 bg-red-500/20 hover:bg-red-500/40 text-red-400 rounded-lg text-xs font-semibold transition-colors"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* Chat Side Panel */}
        {isChatOpen && (
          <div className="fixed inset-0 md:relative md:inset-auto w-full md:w-80 border-l border-white/10 bg-navy-900/95 backdrop-blur-xl flex flex-col h-full z-50 md:z-20">
            <div className="p-4 border-b border-white/5 flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <svg className="w-4 h-4 text-cyan-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                </svg>
                Meeting Chat
              </h3>
              <button
                onClick={() => setIsChatOpen(false)}
                className="text-gray-400 hover:text-white transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Messages Area */}
            <div className="flex-1 p-4 overflow-y-auto space-y-4 custom-scrollbar">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-4">
                  <span className="text-4xl mb-2 text-gray-600">💬</span>
                  <p className="text-sm text-gray-500">No messages yet. Say hello to everyone!</p>
                </div>
              ) : (
                messages.map((msg) => {
                  const isMe = msg.userId === socketRef.current?.id;
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col max-w-[85%] ${isMe ? 'ml-auto items-end' : 'mr-auto items-start'}`}
                    >
                      <span className="text-[10px] text-gray-400 mb-1 px-1 flex items-center gap-1">
                        {isMe ? (
                          msg.isPrivate ? (
                            <>
                              You to <span className="text-cyan-400 font-semibold">{msg.targetName || 'Guest'}</span>
                              <span className="bg-amber-500/20 text-amber-400 px-1 py-0.5 rounded text-[8px] font-bold border border-amber-500/20">🔒 Private</span>
                            </>
                          ) : (
                            'You'
                          )
                        ) : (
                          <>
                            {msg.senderName}
                            {msg.isPrivate && (
                              <span className="bg-amber-500/20 text-amber-400 px-1 py-0.5 rounded text-[8px] font-bold border border-amber-500/20">🔒 Private to You</span>
                            )}
                          </>
                        )}
                        <span> • </span>
                        <span>{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      </span>
                      <div
                        className={`p-3 rounded-2xl text-sm break-words whitespace-pre-wrap text-left ${
                          isMe
                            ? 'bg-cyan-600 text-white rounded-tr-none'
                            : 'bg-navy-800 text-gray-100 rounded-tl-none border border-white/5'
                        } ${msg.isPrivate ? 'border border-amber-500/30 shadow-md shadow-amber-500/5' : ''}`}
                      >
                        {msg.message}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Input Form */}
            {isHost && remoteParticipants.length > 0 && (
              <div className="px-4 py-2 border-t border-white/5 bg-navy-950/40 flex items-center justify-between text-xs text-gray-400">
                <span>Send to:</span>
                <select
                  value={selectedRecipientId}
                  onChange={(e) => setSelectedRecipientId(e.target.value)}
                  className="bg-navy-900 border border-white/10 rounded px-2.5 py-1 text-white focus:outline-none focus:border-cyan-500 text-xs cursor-pointer max-w-[150px] truncate"
                >
                  <option value="everyone">Everyone</option>
                  {remoteParticipants.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.displayName} (Private)
                    </option>
                  ))}
                </select>
              </div>
            )}
            <form onSubmit={sendChatMessage} className="p-4 border-t border-white/5 flex gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Type a message..."
                className="flex-1 px-4 py-2 bg-navy-950/80 border border-white/10 rounded-xl text-sm text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500 transition-colors"
              />
              <button
                type="submit"
                disabled={!chatInput.trim()}
                className="w-10 h-10 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 disabled:hover:bg-cyan-600 text-white rounded-xl flex items-center justify-center transition-colors shrink-0"
              >
                <svg className="w-5 h-5 rotate-90" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                </svg>
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Absolute Emoji Picker (placed outside scrollable container) */}
      {showEmojiPicker && (
        <div className="absolute bottom-24 left-1/2 -translate-x-1/2 bg-navy-900 border border-white/10 rounded-xl p-2 flex gap-2 shadow-2xl backdrop-blur-md z-50 animate-fade-in">
          {['👍', '❤️', '😂', '👏', '🎉'].map(emoji => (
            <button
              key={emoji}
              onClick={() => {
                sendReaction(emoji);
                setShowEmojiPicker(false);
              }}
              className="w-10 h-10 hover:bg-white/10 rounded-lg text-2xl flex items-center justify-center transition-colors"
            >
              {emoji}
            </button>
          ))}
        </div>
      )}

      {/* Custom WebRTC Control Bar */}
      <div className="h-20 md:h-24 px-4 overflow-x-auto bg-navy-950/80 border-t border-white/5 flex items-center justify-start md:justify-center gap-3 md:gap-4 z-10 shrink-0 custom-scrollbar">
        <div className="relative shrink-0">
          <button
            onClick={() => setShowEmojiPicker(!showEmojiPicker)}
            className="w-10 h-10 md:w-12 md:h-12 rounded-full flex items-center justify-center transition-colors bg-navy-800 hover:bg-navy-700 text-gray-300"
            title="React"
          >
            <span className="text-xl">😊</span>
          </button>
        </div>

        <button
          onClick={toggleRaiseHand}
          className={`shrink-0 w-10 h-10 md:w-12 md:h-12 rounded-full flex items-center justify-center transition-colors ${
            raisedHands.includes('local') ? 'bg-cyan-600 text-white' : 'bg-navy-800 hover:bg-navy-700 text-gray-300'
          }`}
          title={raisedHands.includes('local') ? 'Lower Hand' : 'Raise Hand'}
        >
          <span className="text-xl">✋</span>
        </button>

        <button
          onClick={toggleChat}
          className={`shrink-0 w-10 h-10 md:w-12 md:h-12 rounded-full flex items-center justify-center transition-colors relative ${
            isChatOpen ? 'bg-cyan-600 text-white' : 'bg-navy-800 hover:bg-navy-700 text-gray-300'
          }`}
          title="Toggle Chat"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
          </svg>
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 w-5 h-5 bg-cyan-500 text-navy-950 text-[10px] font-bold rounded-full flex items-center justify-center animate-pulse">
              {unreadCount}
            </span>
          )}
        </button>

        <button
          onClick={toggleMute}
          disabled={isMutedByHost && !isHost}
          className={`shrink-0 w-10 h-10 md:w-12 md:h-12 rounded-full flex items-center justify-center transition-colors ${
            isMuted ? 'bg-red-500 hover:bg-red-600 text-white' : 'bg-navy-800 hover:bg-navy-700 text-gray-300'
          } ${isMutedByHost && !isHost ? 'opacity-50 cursor-not-allowed' : ''}`}
          title={isMutedByHost && !isHost ? 'Muted by Host' : isMuted ? 'Unmute Mic' : 'Mute Mic'}
        >
          {isMuted ? (
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3l18 18" />
            </svg>
          ) : (
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
            </svg>
          )}
        </button>

        <button
          onClick={toggleVideo}
          className={`shrink-0 w-10 h-10 md:w-12 md:h-12 rounded-full flex items-center justify-center transition-colors ${
            isVideoOff ? 'bg-red-500 hover:bg-red-600 text-white' : 'bg-navy-800 hover:bg-navy-700 text-gray-300'
          }`}
          title={isVideoOff ? 'Turn Camera On' : 'Turn Camera Off'}
        >
          {isVideoOff ? (
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3l18 18" />
            </svg>
          ) : (
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
          )}
        </button>

        {!isScreenSharing && !isVideoOff && (
          <button
            onClick={flipCamera}
            className="shrink-0 w-10 h-10 md:w-12 md:h-12 rounded-full flex items-center justify-center transition-colors bg-navy-800 hover:bg-navy-700 text-gray-300"
            title="Flip Camera"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 1121.21 7.89M9 11l3-3 3 3m-3-3v12" />
            </svg>
          </button>
        )}

        <button
          onClick={toggleScreenShare}
          disabled={screenShareStatus === 'requesting'}
          className={`shrink-0 w-10 h-10 md:w-12 md:h-12 rounded-full flex items-center justify-center transition-colors ${
            isScreenSharing ? 'bg-cyan-600 hover:bg-cyan-700 text-white animate-pulse' : 'bg-navy-800 hover:bg-navy-700 text-gray-300'
          } ${screenShareStatus === 'requesting' ? 'opacity-50 cursor-not-allowed' : ''}`}
          title={isScreenSharing ? 'Stop Presenting' : screenShareStatus === 'requesting' ? 'Request Pending...' : isHost ? 'Share Screen' : 'Request Screen Share'}
        >
          {screenShareStatus === 'requesting' ? (
            <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          ) : (
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          )}
        </button>

        {isHost && (
          <button
            onClick={isHostRecording ? stopMeetingRecording : startMeetingRecording}
            className={`shrink-0 w-10 h-10 md:w-12 md:h-12 rounded-full flex items-center justify-center transition-colors ${
              isHostRecording ? 'bg-red-500 hover:bg-red-600 text-white animate-pulse' : 'bg-navy-800 hover:bg-navy-700 text-gray-300'
            }`}
            title={isHostRecording ? 'Stop Recording' : 'Record Meeting'}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth={2} />
              <circle cx="12" cy="12" r="4" fill="currentColor" className={isHostRecording ? 'animate-pulse' : ''} />
            </svg>
          </button>
        )}

        {isHost && (
          <button
            onClick={() => {
              setIsWaitingRoomOpen((prev) => {
                const next = !prev;
                if (next) {
                  setIsChatOpen(false);
                }
                return next;
              });
            }}
            className={`shrink-0 w-10 h-10 md:w-12 md:h-12 rounded-full flex items-center justify-center transition-colors relative ${
              isWaitingRoomOpen ? 'bg-cyan-600 text-white' : 'bg-navy-800 hover:bg-navy-700 text-gray-300'
            }`}
            title="Toggle Waiting Room"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
            {waitingRequests.length > 0 && (
              <span className="absolute -top-1 -right-1 w-5 h-5 bg-cyan-500 text-navy-950 text-[10px] font-bold rounded-full flex items-center justify-center animate-pulse">
                {waitingRequests.length}
              </span>
            )}
          </button>
        )}

        <button
          onClick={() => {
            if (isHost) {
              setIsConfirmLeaveOpen(true);
            } else {
              handleLeave();
            }
          }}
          className="shrink-0 px-4 md:px-6 h-10 md:h-12 bg-red-600 hover:bg-red-700 text-white rounded-full font-bold text-sm transition-colors flex items-center gap-2"
          title="Disconnect Meeting"
        >
          <svg className="w-5 h-5 rotate-[135deg]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.94.725l.548 2.2a1 1 0 01-.321.988l-1.305.98a10.582 10.582 0 004.872 4.872l.98-1.305a1 1 0 01.988-.321l2.2.548a1 1 0 01.725.94V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
          </svg>
          Leave
        </button>
      </div>

      {/* Confirm Leave Modal */}
      {isConfirmLeaveOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-6 animate-scale-in">
            <div className="space-y-2">
              <h3 className="text-xl font-bold text-slate-900 keep-white">Leave Meeting</h3>
              <p className="text-sm text-slate-500">
                You are the host of this meeting. Would you like to leave the meeting or end it for all participants?
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 justify-end">
              <button
                onClick={() => setIsConfirmLeaveOpen(false)}
                className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-xl text-sm font-semibold transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  setIsConfirmLeaveOpen(false);
                  handleLeave();
                }}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-xl text-sm font-semibold transition-colors"
              >
                Leave Room
              </button>
              <button
                onClick={() => {
                  setIsConfirmLeaveOpen(false);
                  socketRef.current?.emit('disband-room', { roomName });
                  handleLeave();
                }}
                className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white keep-white rounded-xl text-sm font-semibold transition-colors"
              >
                End Meeting for All
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
