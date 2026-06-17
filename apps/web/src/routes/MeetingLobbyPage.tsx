// ============================================================
// AVI Meet — Meeting Lobby Page
// Pre-join screen: checks host state, registers guest to waiting room
// ============================================================

import React, { useState, useEffect } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { db } from '../services/firebase';
import { collection, addDoc, doc, updateDoc, onSnapshot, query, where, getDocs, limit, serverTimestamp } from 'firebase/firestore';
import { useAuth } from '../components/AuthContext';
import Button from '../components/Button';
import Input from '../components/Input';
import Card from '../components/Card';
import CopyInviteButton from '../components/CopyInviteButton';
import AuthModal from '../components/AuthModal';

interface LocationState {
  displayName?: string;
  title?: string;
  inviteUrl?: string;
  isCreator?: boolean;
}

export default function MeetingLobbyPage() {
  const { roomName } = useParams<{ roomName: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const state = (location.state as LocationState) || {};

  const [displayName, setDisplayName] = useState(state.displayName || sessionStorage.getItem('meet_display_name') || '');
  const [meetingTitle, setMeetingTitle] = useState(state.title || 'Meeting');
  const [inviteUrl, setInviteUrl] = useState(
    state.inviteUrl || `${window.location.origin}/meeting/${roomName}`
  );
  const [hostId, setHostId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isWaiting, setIsWaiting] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);

  // Pre-fill display name when user is logged in
  useEffect(() => {
    if (user && !displayName) {
      setDisplayName(user.displayName || user.email?.split('@')[0] || '');
    }
  }, [user, displayName]);



  // Clean up waiting request if guest navigates away via other means (e.g. closing tab)
  useEffect(() => {
    return () => {
      const waitDocId = sessionStorage.getItem('waiting_room_doc_id');
      if (waitDocId) {
        updateDoc(doc(db, 'waiting_room', waitDocId), {
          status: 'cancelled',
        }).catch((err) => console.error('Error cancelling waiting request:', err));
        sessionStorage.removeItem('waiting_room_doc_id');
      }
    };
  }, []);

  // Fetch meeting details and determine the host from Firestore
  useEffect(() => {
    if (roomName) {
      const q = query(
        collection(db, 'meetings'),
        where('roomName', '==', roomName),
        limit(1)
      );
      getDocs(q)
        .then((snapshot) => {
          if (!snapshot.empty) {
            const meetingDoc = snapshot.docs[0].data();
            setMeetingTitle(meetingDoc.title);
            setHostId(meetingDoc.hostId || null);
            if (meetingDoc.inviteUrl) {
              setInviteUrl(meetingDoc.inviteUrl);
            }
          }
        })
        .catch((err) => {
          console.error('Error fetching meeting details:', err);
        });
    }
  }, [roomName]);

  const handleJoinMeeting = async () => {
    if (!displayName.trim()) {
      setError('Please enter your display name to join.');
      return;
    }
    if (!roomName) {
      setError('Invalid room. Please go back and try again.');
      return;
    }

    setError('');
    setIsLoading(true);

    const isHost = user && hostId === user.uid;

    if (isHost) {
      // Host joins directly
      sessionStorage.setItem('meet_display_name', displayName.trim());
      sessionStorage.setItem(`admitted_${roomName}`, 'true');
      setIsLoading(false);
      navigate(`/room/${roomName}`, {
        replace: true,
        state: {
          displayName: displayName.trim(),
          title: meetingTitle,
        },
      });
    } else {
      // Guest must go to waiting room
      try {
        setIsWaiting(true);
        const waitDocRef = await addDoc(collection(db, 'waiting_room'), {
          roomName,
          participantName: displayName.trim(),
          status: 'waiting',
          createdAt: serverTimestamp(),
        });
        sessionStorage.setItem('waiting_room_doc_id', waitDocRef.id);

        // Listen for host action (admit / decline)
        const unsubscribe = onSnapshot(doc(db, 'waiting_room', waitDocRef.id), (snapshot) => {
          const data = snapshot.data();
          if (data) {
            if (data.status === 'admitted') {
              unsubscribe();
              sessionStorage.removeItem('waiting_room_doc_id');
              sessionStorage.setItem('meet_display_name', displayName.trim());
              sessionStorage.setItem(`admitted_${roomName}`, 'true');
              setIsLoading(false);
              setIsWaiting(false);
              navigate(`/room/${roomName}`, {
                replace: true,
                state: {
                  displayName: displayName.trim(),
                  title: meetingTitle,
                },
              });
            } else if (data.status === 'declined') {
              unsubscribe();
              sessionStorage.removeItem('waiting_room_doc_id');
              setError('The meeting host declined your request to join.');
              setIsLoading(false);
              setIsWaiting(false);
            }
          }
        });
      } catch (err: any) {
        console.error('Error entering waiting room:', err);
        setError('Failed to request entry. Please try again.');
        setIsLoading(false);
        setIsWaiting(false);
      }
    }
  };

  if (!user) {
    return (
      <div className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <Card className="w-full max-w-md text-center p-8 space-y-6 animate-slide-up" glow>
          <div className="space-y-4">
            <div className="w-16 h-16 mx-auto rounded-full bg-cyan-500/10 flex items-center justify-center text-cyan-400">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
            </div>
            <h1 className="text-2xl font-bold text-white">Authentication Required</h1>
            <p className="text-gray-400 text-sm">
              To join this meeting, you must log in or create an account first.
            </p>
          </div>

          <Button
            size="lg"
            className="w-full"
            onClick={() => setIsAuthOpen(true)}
            id="lobby-login-btn"
          >
            Sign In / Sign Up
          </Button>

          <div className="text-center">
            <button
              onClick={() => navigate('/', { replace: true })}
              className="text-sm text-gray-500 hover:text-white transition-colors"
              id="lobby-back-btn-auth"
            >
              ← Back to Home
            </button>
          </div>
          <AuthModal isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} />
        </Card>
      </div>
    );
  }

  return (
    <div className="flex-1 flex items-center justify-center p-4 sm:p-8">
      <Card className="w-full max-w-md animate-slide-up" glow>
        <div className="space-y-6">
          {/* Header */}
          <div className="text-center space-y-2">
            <div className="inline-flex items-center gap-2 bg-cyan-500/10 text-cyan-400 text-xs font-medium px-3 py-1.5 rounded-full mb-2">
              <span className="w-2 h-2 bg-cyan-400 rounded-full animate-pulse" />
              {isWaiting ? 'Waiting Room' : 'Ready to join'}
            </div>
            <h1 className="text-2xl font-bold">{meetingTitle}</h1>
            <p className="text-sm text-gray-500 font-mono">
              {roomName}
            </p>
          </div>

          {isWaiting ? (
            <div className="text-center py-8 space-y-4">
              <div className="w-16 h-16 mx-auto rounded-full border-2 border-cyan-500/20 border-t-cyan-400 animate-spin" />
              <div className="space-y-1">
                <p className="text-white font-medium text-sm">Asking to join...</p>
                <p className="text-gray-400 text-xs px-4">
                  Please wait here. The meeting host will admit you shortly.
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* Preview card (avatar placeholder) */}
              <div className="aspect-video bg-navy-800/50 rounded-xl border border-white/5 flex items-center justify-center">
                <div className="flex flex-col items-center gap-3">
                  <div className="w-20 h-20 rounded-full bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-3xl font-bold">
                    {displayName ? displayName.charAt(0).toUpperCase() : '?'}
                  </div>
                  <span className="text-sm text-gray-400">
                    {displayName || 'Enter your name below'}
                  </span>
                </div>
              </div>

              {/* Display name input */}
              {!state.displayName && (
                <Input
                  label="Your Display Name"
                  placeholder="e.g. Avinash"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  id="lobby-display-name"
                  autoFocus
                />
              )}

              {error && (
                <div className="bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3 text-sm text-red-400">
                  {error}
                </div>
              )}

              {/* Actions */}
              <div className="flex flex-col gap-3">
                <Button
                  size="lg"
                  className="w-full"
                  onClick={handleJoinMeeting}
                  isLoading={isLoading}
                  id="lobby-join-btn"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                  Join Meeting
                </Button>

                <CopyInviteButton inviteUrl={inviteUrl} />
              </div>
            </>
          )}

          {/* Back link */}
          <div className="text-center">
            <button
              onClick={() => navigate('/', { replace: true })}
              className="text-sm text-gray-500 hover:text-white transition-colors"
              id="lobby-back-btn"
            >
              ← Back to Home
            </button>
          </div>
        </div>
      </Card>
    </div>
  );
}
