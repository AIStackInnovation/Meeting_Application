// ============================================================
// AVI Meet — Room Name Generator
// Creates URL-friendly room names from meeting titles.
// ============================================================

/**
 * Generate a unique, URL-safe room name.
 * Format: slugified-title-randomchars
 * Example: "Daily Standup" → "daily-standup-a3x8k2"
 */
export function generateRoomName(title: string): string {
  const slug = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '') // Remove special chars
    .replace(/\s+/g, '-')          // Spaces to hyphens
    .replace(/-+/g, '-')           // Collapse multiple hyphens
    .substring(0, 30);             // Limit length

  const randomPart = generateRandomString(6);
  return slug ? `${slug}-${randomPart}` : randomPart;
}

/**
 * Generate a random alphanumeric string.
 * Using Math.random for simplicity — nanoid is available but
 * this avoids ESM import issues with nanoid v5 in CommonJS.
 */
function generateRandomString(length: number): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}
