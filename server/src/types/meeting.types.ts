// ============================================================
// AVI Meet — Server-side Meeting Types
// Internal types used by the meeting service (in-memory store).
// ============================================================

export interface StoredMeeting {
  roomName: string;
  title: string;
  createdBy: string;
  createdAt: Date;
  inviteUrl: string;
}
