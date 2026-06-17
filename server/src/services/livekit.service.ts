// ============================================================
// AVI Meet — LiveKit Service
// Generates access tokens for participants to join rooms.
// Uses livekit-server-sdk v2.x.
// ============================================================

import { AccessToken } from 'livekit-server-sdk';
import { env } from '../config/env';

interface TokenOptions {
  roomName: string;
  participantName: string;
  /** Token time-to-live in seconds. Default: 6 hours */
  ttlSeconds?: number;
}

/**
 * Generate a LiveKit access token for a participant.
 * The token grants:
 * - roomJoin: true
 * - canPublish: true (audio/video)
 * - canSubscribe: true
 * - canPublishData: true (chat messages)
 */
export async function generateToken(options: TokenOptions): Promise<string> {
  const { roomName, participantName, ttlSeconds = 6 * 60 * 60 } = options;

  const token = new AccessToken(env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET, {
    identity: participantName,
    name: participantName,
    ttl: ttlSeconds,
  });

  token.addGrant({
    roomJoin: true,
    room: roomName,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
  });

  return await token.toJwt();
}

/** Get the LiveKit WebSocket URL from environment */
export function getLiveKitUrl(): string {
  return env.LIVEKIT_URL;
}
