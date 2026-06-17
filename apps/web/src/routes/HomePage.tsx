// ============================================================
// AVI Meet — Home Page
// Landing page with Create, Join, Schedule, and history dashboard
// ============================================================

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { APP_NAME, APP_TAGLINE } from '../utils/constants';
import { createMeeting } from '../services/meetingApi';
import { useAuth } from '../components/AuthContext';
import { db } from '../services/firebase';
import { collection, addDoc, query, where, getDocs, orderBy, serverTimestamp } from 'firebase/firestore';
import Button from '../components/Button';
import Input from '../components/Input';
import Card from '../components/Card';
import AuthModal from '../components/AuthModal';
import logo from '../assets/logo.svg';

type Mode = 'home' | 'create' | 'join' | 'schedule';

interface SavedMeeting {
  id: string;
  roomName: string;
  title: string;
  createdAt: any;
  scheduledTime: Date | null;
  inviteUrl: string;
}

export default function HomePage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [mode, setMode] = useState<Mode>('home');
  const [displayName, setDisplayName] = useState('');
  const [meetingTitle, setMeetingTitle] = useState('');
  const [scheduledDateTime, setScheduledDateTime] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [pastMeetings, setPastMeetings] = useState<SavedMeeting[]>([]);
  const [upcomingMeetings, setUpcomingMeetings] = useState<SavedMeeting[]>([]);
  const [isAuthOpen, setIsAuthOpen] = useState(false);

  // Pre-fill display name when user logs in
  useEffect(() => {
    if (user) {
      setDisplayName(user.displayName || user.email?.split('@')[0] || '');
      fetchMeetings();
    } else {
      setDisplayName('');
      setPastMeetings([]);
      setUpcomingMeetings([]);
    }
  }, [user]);

  // Fetch meetings from Firestore (both scheduled and past)
  const fetchMeetings = async () => {
    if (!user) return;
    try {
      const q = query(
        collection(db, 'meetings'),
        where('hostId', '==', user.uid),
        orderBy('createdAt', 'desc')
      );
      const querySnapshot = await getDocs(q);
      const pastList: SavedMeeting[] = [];
      const upcomingList: SavedMeeting[] = [];
      
      const now = new Date();

      querySnapshot.forEach((doc) => {
        const data = doc.data();
        let scheduledTime: Date | null = null;
        
        if (data.scheduledTime) {
          // If scheduledTime is stored as a ISO string or timestamp
          scheduledTime = new Date(data.scheduledTime);
        }

        const meetingItem: SavedMeeting = {
          id: doc.id,
          roomName: data.roomName,
          title: data.title,
          createdAt: data.createdAt?.toDate() || new Date(),
          scheduledTime,
          inviteUrl: data.inviteUrl,
        };

        if (scheduledTime && scheduledTime > now) {
          upcomingList.push(meetingItem);
        } else {
          pastList.push(meetingItem);
        }
      });

      // Sort upcoming by date ascending (soonest first)
      upcomingList.sort((a, b) => (a.scheduledTime?.getTime() || 0) - (b.scheduledTime?.getTime() || 0));

      setPastMeetings(pastList); // show all past meetings
      setUpcomingMeetings(upcomingList); // show all upcoming
    } catch (err) {
      console.error('Error fetching meetings:', err);
    }
  };

  // ── Create or Schedule Meeting ──────────────────────────────

  const handleCreateOrSchedule = async () => {
    if (!user) {
      setIsAuthOpen(true);
      return;
    }

    if (!displayName.trim()) {
      setError('Please enter your display name.');
      return;
    }

    if (mode === 'schedule' && !scheduledDateTime) {
      setError('Please select a date and time for the meeting.');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      const title = meetingTitle.trim() || 'Untitled Meeting';
      const response = await createMeeting({
        title,
        createdBy: displayName.trim(),
      });

      // Meeting details to save
      const meetingData: any = {
        roomName: response.roomName,
        title: response.title,
        hostId: user.uid,
        hostName: displayName.trim(),
        createdAt: serverTimestamp(),
        inviteUrl: `${window.location.origin}/meeting/${response.roomName}`,
      };

      if (mode === 'schedule') {
        meetingData.scheduledTime = new Date(scheduledDateTime).toISOString();
      }

      // Save meeting record in Firestore
      await addDoc(collection(db, 'meetings'), meetingData);

      if (mode === 'schedule') {
        // If scheduled, show success and return to dashboard
        setMode('home');
        setMeetingTitle('');
        setScheduledDateTime('');
        fetchMeetings();
      } else {
        // If instant, navigate directly to lobby
        navigate(`/meeting/${response.roomName}`, {
          state: {
            displayName: displayName.trim(),
            title: response.title,
            inviteUrl: meetingData.inviteUrl,
            isCreator: true,
          },
        });
      }
    } catch (err: any) {
      setError(err.message || 'Failed to create meeting. Is the server running?');
    } finally {
      setIsLoading(false);
    }
  };

  // ── Join Meeting ───────────────────────────────────────────

  const handleJoin = () => {
    if (!displayName.trim()) {
      setError('Please enter your display name.');
      return;
    }
    if (!roomCode.trim()) {
      setError('Please enter a room code or meeting link.');
      return;
    }

    setError('');

    // Extract room name from full URL or use directly
    let roomName = roomCode.trim();
    try {
      const url = new URL(roomName);
      const pathParts = url.pathname.split('/');
      roomName = pathParts[pathParts.length - 1] || roomName;
    } catch {
      // Not a URL, use as-is (it's a room code)
    }

    navigate(`/meeting/${roomName}`, {
      state: {
        displayName: displayName.trim(),
        isCreator: false,
      },
    });
  };

  const clickCreateButton = () => {
    if (!user) {
      setIsAuthOpen(true);
    } else {
      setMode('create');
    }
  };

  const clickScheduleButton = () => {
    if (!user) {
      setIsAuthOpen(true);
    } else {
      setMode('schedule');
    }
  };

  return (
    <div className="flex-1 flex flex-col md:flex-row items-center justify-center p-4 sm:p-8 max-w-7xl mx-auto w-full gap-8 md:gap-12">
      {/* Left / Center Main Card */}
      <div className="w-full max-w-lg animate-fade-in space-y-8">
        {mode === 'home' && (
          <div className="text-center space-y-8">
            {/* Logo */}
            <div className="flex justify-center">
              <img
                src={logo}
                alt={APP_NAME}
                className="h-24 w-auto object-contain animate-pulse-glow"
              />
            </div>

            <div className="space-y-3">
              <p className="text-lg text-gray-400 max-w-md mx-auto">
                {APP_TAGLINE}
              </p>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-4 justify-center pt-4">
              <Button
                size="lg"
                onClick={clickCreateButton}
                id="btn-create-meeting"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                </svg>
                Create New Meeting
              </Button>

              <Button
                variant="secondary"
                size="lg"
                onClick={clickScheduleButton}
                id="btn-schedule-meeting"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                Schedule Meeting
              </Button>

              <Button
                variant="secondary"
                size="lg"
                onClick={() => setMode('join')}
                id="btn-join-meeting"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                Join Meeting
              </Button>
            </div>

            {/* Features */}
            <div className="grid grid-cols-3 gap-4 pt-4">
              {[
                { icon: '🔒', label: 'Self-Hosted' },
                { icon: '🎥', label: 'HD Video' },
                { icon: '🖥️', label: 'Screen Share' },
              ].map((feature) => (
                <div
                  key={feature.label}
                  className="text-center space-y-2 p-3 rounded-xl bg-navy-900/30 border border-white/5"
                >
                  <div className="text-2xl">{feature.icon}</div>
                  <div className="text-xs text-gray-400 font-medium">{feature.label}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Create / Schedule Meeting Form */}
        {(mode === 'create' || mode === 'schedule') && (
          <Card className="animate-slide-up">
            <div className="space-y-6">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => { setMode('home'); setError(''); }}
                  className="text-gray-400 hover:text-white transition-colors"
                  id="btn-back-create"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                  </svg>
                </button>
                <h2 className="text-xl font-bold">
                  {mode === 'schedule' ? 'Schedule New Meeting' : 'Create New Meeting'}
                </h2>
              </div>

              <Input
                label="Your Display Name"
                placeholder="e.g. Avinash"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                id="input-display-name-create"
                autoFocus
              />

              <Input
                label="Meeting Title (optional)"
                placeholder="e.g. Daily Standup"
                value={meetingTitle}
                onChange={(e) => setMeetingTitle(e.target.value)}
                id="input-meeting-title"
              />

              {mode === 'schedule' && (
                <Input
                  label="Select Date & Time"
                  type="datetime-local"
                  value={scheduledDateTime}
                  onChange={(e) => setScheduledDateTime(e.target.value)}
                  id="input-schedule-time"
                />
              )}

              {error && (
                <div className="bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3 text-sm text-red-400">
                  {error}
                </div>
              )}

              <Button
                size="lg"
                className="w-full"
                onClick={handleCreateOrSchedule}
                isLoading={isLoading}
                id="btn-create-submit"
              >
                {mode === 'schedule' ? 'Schedule Meeting' : 'Create & Go to Lobby'}
              </Button>
            </div>
          </Card>
        )}

        {/* Join Meeting Form */}
        {mode === 'join' && (
          <Card className="animate-slide-up">
            <div className="space-y-6">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => { setMode('home'); setError(''); }}
                  className="text-gray-400 hover:text-white transition-colors"
                  id="btn-back-join"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                  </svg>
                </button>
                <h2 className="text-xl font-bold">Join Meeting</h2>
              </div>

              <Input
                label="Your Display Name"
                placeholder="e.g. Avinash"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                id="input-display-name-join"
                autoFocus
              />

              <Input
                label="Room Code or Meeting Link"
                placeholder="e.g. daily-standup-abc123 or full URL"
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value)}
                id="input-room-code"
              />

              {error && (
                <div className="bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3 text-sm text-red-400">
                  {error}
                </div>
              )}

              <Button
                size="lg"
                className="w-full"
                onClick={handleJoin}
                id="btn-join-submit"
              >
                Go to Lobby
              </Button>
            </div>
          </Card>
        )}
      </div>

      {/* Right Dashboard / Past & Scheduled Meetings Panel (Only visible if user logged in & home mode) */}
      {user && mode === 'home' && (
        <div className="w-full max-w-sm animate-fade-in space-y-6">
          {/* Scheduled / Upcoming Meetings */}
          {upcomingMeetings.length > 0 && (
            <Card className="p-6 border border-emerald-500/10 bg-navy-900/20" glow>
              <div className="space-y-4">
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <svg className="w-5 h-5 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  Upcoming Meetings
                </h3>

                <div className="space-y-3">
                  {upcomingMeetings.map((m) => (
                    <div
                      key={m.id}
                      className="p-3.5 rounded-xl bg-navy-950/50 border border-emerald-500/10 hover:border-emerald-500/30 transition-all group flex items-center justify-between"
                    >
                      <div className="space-y-1 pr-2">
                        <h4 className="font-semibold text-sm text-white group-hover:text-emerald-400 transition-colors truncate max-w-[150px]">
                          {m.title}
                        </h4>
                        <p className="text-xs text-emerald-400 font-medium">
                          {m.scheduledTime ? m.scheduledTime.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => {
                          navigate(`/meeting/${m.roomName}`, {
                            state: {
                              displayName: displayName || user.displayName || 'Host',
                              title: m.title,
                              inviteUrl: m.inviteUrl,
                            },
                          });
                        }}
                      >
                        Start
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          )}

          {/* Past / Recent Meetings */}
          <Card className="p-6 border border-white/5 bg-navy-900/20" glow>
            <div className="space-y-4">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <svg className="w-5 h-5 text-cyan-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Recent Meetings
              </h3>

              {pastMeetings.length === 0 ? (
                <div className="text-center py-8 text-gray-500 text-sm">
                  No past meetings.
                </div>
              ) : (
                <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
                  {pastMeetings.map((m) => (
                    <div
                      key={m.id}
                      className="p-3.5 rounded-xl bg-navy-950/50 border border-white/5 hover:border-cyan-500/30 transition-all group flex items-center justify-between"
                    >
                      <div className="space-y-1 pr-2">
                        <h4 className="font-semibold text-sm text-white group-hover:text-cyan-400 transition-colors truncate max-w-[150px]">
                          {m.title}
                        </h4>
                        <p className="text-xs text-gray-500">
                          {m.createdAt ? m.createdAt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Just now'}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        onClick={() => {
                          navigate(`/meeting/${m.roomName}`, {
                            state: {
                              displayName: displayName || user.displayName || 'Host',
                              title: m.title,
                              inviteUrl: m.inviteUrl,
                            },
                          });
                        }}
                      >
                        Rejoin
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>
        </div>
      )}

      <AuthModal isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} />
    </div>
  );
}
