// ============================================================
// AVI Meet — Environment Configuration
// Centralized env loading with validation via zod.
// ============================================================

import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';

// Load .env from the server directory
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const envSchema = z.object({
  PORT: z.string().default('5000'),
  CLIENT_URL: z.string().default('http://localhost:5173'),
  LIVEKIT_API_KEY: z.string().min(1, 'LIVEKIT_API_KEY is required'),
  LIVEKIT_API_SECRET: z.string().min(1, 'LIVEKIT_API_SECRET is required'),
  LIVEKIT_URL: z.string().default('ws://localhost:7880'),
});

function loadEnv() {
  const parsed = envSchema.safeParse(process.env);

  if (!parsed.success) {
    console.error('❌ Invalid environment variables:');
    console.error(parsed.error.format());
    console.error('\n💡 Copy server/.env.example to server/.env and fill in values.');
    process.exit(1);
  }

  return parsed.data;
}

export const env = loadEnv();
