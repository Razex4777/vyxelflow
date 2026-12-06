/**
 * Tool Name Filter
 * Filters internal protocol tool names from being logged as external tools in chat_logs.
 */

// Internal protocol names that should NOT be logged as external tools in tools_used column
const INTERNAL_PROTOCOL_TOOLS = [
  'anti_spam',
  'urgence',
  'engagement',
  'anticipatory_soul',
  'anticipatory_soul_text',
  'comment_bridge',
  'mood_analyzer'
];

/**
 * Filter tool name to exclude internal protocols from being logged as external tools in DB.
 * Returns null if the tool name matches an internal protocol, otherwise returns the original name.
 */
export function filterToolNameForDB(name: string | undefined): string | null {
  if (!name) return null;
  const lowerName = name.toLowerCase();
  const isProtocol = INTERNAL_PROTOCOL_TOOLS.some(p => lowerName.includes(p.toLowerCase()));
  return isProtocol ? null : name;
}
