// ============================================================
// Jode X Meet — Web Meeting API Service
// Direct fetch wrapper for the Express server endpoints.
// ============================================================

const API_BASE = '';

export interface CreateMeetingRequest {
  title: string;
  createdBy: string;
}

export interface CreateMeetingResponse {
  roomName: string;
  title: string;
  inviteUrl: string;
}

/**
 * Create a new meeting room via the server API.
 */
export async function createMeeting(data: CreateMeetingRequest): Promise<CreateMeetingResponse> {
  const res = await fetch(`${API_BASE}/api/meetings/create`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Failed to create meeting: ${res.status}`);
  }
  return res.json();
}
