// ============================================================
// Jode X Meet — Meeting Controller
// Handles HTTP request validation and response formatting.
// ============================================================

import { Request, Response } from 'express';
import { z } from 'zod';
import * as meetingService from '../services/meeting.service';

// ── Request Validation Schemas ──────────────────────────────

const createMeetingSchema = z.object({
  title: z.string().min(1, 'Meeting title is required').max(100),
  createdBy: z.string().min(1, 'Creator name is required').max(50),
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
