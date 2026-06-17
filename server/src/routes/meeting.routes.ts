// ============================================================
// AVI Meet — Meeting Routes
// ============================================================

import { Router } from 'express';
import * as meetingController from '../controllers/meeting.controller';

const router = Router();

// Create a new meeting
router.post('/create', meetingController.createMeeting);

// Generate LiveKit access token
router.post('/token', meetingController.getToken);

// Get meeting details
router.get('/:roomName', meetingController.getMeeting);

export default router;
