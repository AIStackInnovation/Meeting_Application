// ============================================================
// Jode X Meet — Environment Configuration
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
});

function loadEnv() {
  const parsed = envSchema.safeParse(process.env);

  if (!parsed.success) {
    console.error('❌ Invalid environment variables:');
    console.error(parsed.error.format());
    process.exit(1);
  }

  return parsed.data;
}

export const env = loadEnv();
