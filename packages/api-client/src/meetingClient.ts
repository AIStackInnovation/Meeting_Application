// ============================================================
// AVI Meet — API Client
// Shared fetch-based client for web and mobile apps.
// Base URL is configurable per environment.
// ============================================================

import type {
  CreateMeetingRequest,
  CreateMeetingResponse,
  TokenRequest,
  TokenResponse,
  Meeting,
  HealthResponse,
} from '@avi-meet/types';

/** Default base URL for local development */
const DEFAULT_BASE_URL = 'http://localhost:5000';

let baseUrl = DEFAULT_BASE_URL;

/**
 * Configure the API client base URL.
 * Call this once at app startup.
 */
export function setBaseUrl(url: string): void {
  baseUrl = url.replace(/\/+$/, ''); // Remove trailing slashes
}

/** Get the current base URL */
export function getBaseUrl(): string {
  return baseUrl;
}

/**
 * Internal fetch wrapper with error handling.
 */
async function apiFetch<T>(
  endpoint: string,
  options?: RequestInit
): Promise<T> {
  const url = `${baseUrl}${endpoint}`;

  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
    ...options,
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    throw new Error(
      errorBody.error || `API request failed: ${response.status} ${response.statusText}`
    );
  }

  return response.json() as Promise<T>;
}

// ── Public API Methods ──────────────────────────────────────

/** Check if the backend server is running */
export function checkHealth(): Promise<HealthResponse> {
  return apiFetch<HealthResponse>('/health');
}

/** Create a new meeting room */
export function createMeeting(
  data: CreateMeetingRequest
): Promise<CreateMeetingResponse> {
  return apiFetch<CreateMeetingResponse>('/api/meetings/create', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

/** Get a LiveKit access token for joining a meeting */
export function getMeetingToken(
  data: TokenRequest
): Promise<TokenResponse> {
  return apiFetch<TokenResponse>('/api/meetings/token', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

/** Get meeting details by room name */
export function getMeeting(roomName: string): Promise<Meeting> {
  return apiFetch<Meeting>(`/api/meetings/${encodeURIComponent(roomName)}`);
}
