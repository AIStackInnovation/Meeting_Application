// ============================================================
// Jode X Meet — Meeting Routes
// ============================================================

import { Router } from 'express';
import * as meetingController from '../controllers/meeting.controller';

const router = Router();

// Create a new meeting
router.post('/create', meetingController.createMeeting);

// Get meeting details
router.get('/:roomName', meetingController.getMeeting);

export default router;
