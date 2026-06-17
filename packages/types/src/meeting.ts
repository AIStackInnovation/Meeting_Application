// ============================================================
// AVI Meet — Shared Meeting Types
// These types define the API contract between frontend and backend.
// Keep them simple (JSON-serializable) for future Flutter/Dart conversion.
// ============================================================

/** Represents a meeting room stored on the server */
export interface Meeting {
  roomName: string;
  title: string;
  createdBy: string;
  createdAt: string; // ISO date string
  inviteUrl: string;
}

/** POST /api/meetings/create — Request body */
export interface CreateMeetingRequest {
  title: string;
  createdBy: string;
}

/** POST /api/meetings/create — Response body */
export interface CreateMeetingResponse {
  roomName: string;
  title: string;
  inviteUrl: string;
}

/** POST /api/meetings/token — Request body */
export interface TokenRequest {
  roomName: string;
  participantName: string;
}

/** POST /api/meetings/token — Response body */
export interface TokenResponse {
  token: string;
  url: string;
}

/** GET /health — Response */
export interface HealthResponse {
  status: string;
  service: string;
}

/** Generic API error response */
export interface ApiError {
  error: string;
  details?: string;
}
