// ============================================================
// AVI Meet — Web Meeting API Service
// Uses the shared api-client, configured for web environment.
// ============================================================

import { setBaseUrl, createMeeting, getMeetingToken, getMeeting, checkHealth } from '@avi-meet/api-client';
import { API_BASE_URL } from '../utils/constants';
import type { CreateMeetingRequest, CreateMeetingResponse, TokenRequest, TokenResponse, Meeting } from '@avi-meet/types';

// Configure API client base URL
// Empty string = same origin (Vite proxy handles /api → localhost:5000)
setBaseUrl(API_BASE_URL);

// Re-export all API methods for use in components
export { createMeeting, getMeetingToken, getMeeting, checkHealth };
export type { CreateMeetingRequest, CreateMeetingResponse, TokenRequest, TokenResponse, Meeting };
