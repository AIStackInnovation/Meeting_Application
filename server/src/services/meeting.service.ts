// ============================================================
// AVI Meet — Meeting Service
// In-memory meeting store for MVP.
// Structure is ready for PostgreSQL/Supabase migration.
// ============================================================

import { StoredMeeting } from '../types/meeting.types';
import { generateRoomName } from '../utils/generateRoomName';
import { env } from '../config/env';

// In-memory store — replace with database in production
const meetings = new Map<string, StoredMeeting>();

interface CreateMeetingInput {
  title: string;
  createdBy: string;
}

/**
 * Create a new meeting and store it.
 * Returns the stored meeting data.
 */
export function createMeeting(input: CreateMeetingInput): StoredMeeting {
  const roomName = generateRoomName(input.title);
  const clientUrl = env.CLIENT_URL;

  const meeting: StoredMeeting = {
    roomName,
    title: input.title || 'Untitled Meeting',
    createdBy: input.createdBy,
    createdAt: new Date(),
    inviteUrl: `${clientUrl}/meeting/${roomName}`,
  };

  meetings.set(roomName, meeting);
  console.log(`📋 Meeting created: "${meeting.title}" (${roomName})`);

  return meeting;
}

/**
 * Get a meeting by room name.
 * Returns null if not found.
 */
export function getMeeting(roomName: string): StoredMeeting | null {
  return meetings.get(roomName) || null;
}

/**
 * List all meetings (for debugging/admin).
 */
export function listMeetings(): StoredMeeting[] {
  return Array.from(meetings.values());
}
