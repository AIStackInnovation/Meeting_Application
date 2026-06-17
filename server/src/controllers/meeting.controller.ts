// ============================================================
// AVI Meet — Meeting Controller
// Handles HTTP request validation and response formatting.
// Business logic is delegated to services.
// ============================================================

import { Request, Response } from 'express';
import { z } from 'zod';
import * as meetingService from '../services/meeting.service';
import * as livekitService from '../services/livekit.service';

// ── Request Validation Schemas ──────────────────────────────

const createMeetingSchema = z.object({
  title: z.string().min(1, 'Meeting title is required').max(100),
  createdBy: z.string().min(1, 'Creator name is required').max(50),
});

const tokenRequestSchema = z.object({
  roomName: z.string().min(1, 'Room name is required'),
  participantName: z.string().min(1, 'Participant name is required').max(50),
});

// ── Controllers ─────────────────────────────────────────────

/**
 * POST /api/meetings/create
 * Create a new meeting room.
 */
export async function createMeeting(req: Request, res: Response): Promise<void> {
  try {
    const parsed = createMeetingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid request body',
        details: parsed.error.errors.map((e) => e.message).join(', '),
      });
      return;
    }

    const meeting = meetingService.createMeeting(parsed.data);

    res.status(201).json({
      roomName: meeting.roomName,
      title: meeting.title,
      inviteUrl: meeting.inviteUrl,
    });
  } catch (error) {
    console.error('Error creating meeting:', error);
    res.status(500).json({ error: 'Failed to create meeting' });
  }
}

/**
 * POST /api/meetings/token
 * Generate a LiveKit access token for joining a room.
 */
export async function getToken(req: Request, res: Response): Promise<void> {
  try {
    const parsed = tokenRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid request body',
        details: parsed.error.errors.map((e) => e.message).join(', '),
      });
      return;
    }

    const { roomName, participantName } = parsed.data;

    const token = await livekitService.generateToken({
      roomName,
      participantName,
    });

    // Dynamically adjust LiveKit URL based on how the API was accessed
    let livekitUrl = livekitService.getLiveKitUrl();
    const requestHost = req.headers.host || '';
    
    if (livekitUrl.includes('localhost') || livekitUrl.includes('127.0.0.1')) {
      const hostname = requestHost.split(':')[0];
      const isIP = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/.test(hostname);
      
      if (isIP && hostname !== '127.0.0.1') {
        livekitUrl = livekitUrl
          .replace('localhost', hostname)
          .replace('127.0.0.1', hostname);
      }
    }

    // Upgrade to secure WebSockets if the request came over HTTPS (e.g. ngrok)
    const isSecure = req.secure || req.headers['x-forwarded-proto'] === 'https';
    if (isSecure && livekitUrl.startsWith('ws://')) {
      livekitUrl = livekitUrl.replace('ws://', 'wss://');
    }

    res.json({
      token,
      url: livekitUrl,
    });
  } catch (error) {
    console.error('Error generating token:', error);
    res.status(500).json({ error: 'Failed to generate access token' });
  }
}

/**
 * GET /api/meetings/:roomName
 * Get meeting details by room name.
 */
export async function getMeeting(req: Request<{ roomName: string }>, res: Response): Promise<void> {
  try {
    const { roomName } = req.params;

    if (!roomName) {
      res.status(400).json({ error: 'Room name is required' });
      return;
    }

    const meeting = meetingService.getMeeting(roomName);

    if (!meeting) {
      // Even if meeting isn't in our store, allow joining
      // (the room may have been created directly or the server restarted)
      res.json({
        roomName,
        title: 'Meeting',
        createdBy: 'Unknown',
        createdAt: new Date().toISOString(),
        inviteUrl: '',
      });
      return;
    }

    res.json({
      roomName: meeting.roomName,
      title: meeting.title,
      createdBy: meeting.createdBy,
      createdAt: meeting.createdAt.toISOString(),
      inviteUrl: meeting.inviteUrl,
    });
  } catch (error) {
    console.error('Error getting meeting:', error);
    res.status(500).json({ error: 'Failed to get meeting details' });
  }
}
