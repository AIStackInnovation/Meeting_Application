// ============================================================
// AVI Meet Mobile — Meeting API Service
// Uses the shared api-client configured for mobile.
// ============================================================

import { setBaseUrl, createMeeting, getMeetingToken, getMeeting, checkHealth } from '@avi-meet/api-client';

// For Android emulator, 10.0.2.2 maps to host machine's localhost.
// For iOS simulator, localhost works directly.
// For physical device, use your computer's local IP address.
const MOBILE_API_BASE_URL = 'http://10.0.2.2:5000';

// Configure the API client for mobile
setBaseUrl(MOBILE_API_BASE_URL);

export { createMeeting, getMeetingToken, getMeeting, checkHealth };
