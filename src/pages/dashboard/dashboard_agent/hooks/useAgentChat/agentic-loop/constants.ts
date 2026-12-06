/**
 * Constants for the agentic loop
 *
 * Pulled out so they can be tweaked / referenced from sibling modules
 * without dragging the whole loop into scope.
 */

/** Maximum agentic loop iterations before forcing a stop. */
export const MAX_DEPTH = 50;

/** Max consecutive identical tool call iterations before force-breaking. */
export const MAX_CONSECUTIVE_DUPLICATES = 5;

/** Maximum chars from a tool result that get fed back to the model. */
export const MAX_TOOL_RESULT_CHARS = 8000;

/** Maximum chars of any tool result preview shown in the UI. */
export const TOOL_CARD_RESULT_PREVIEW_CHARS = 2000;

/**
 * Known tool-call fingerprint keys.
 *
 * When the model "thinks out loud" in the main text stream, it sometimes
 * dumps a raw JSON object that corresponds to a tool call (usually
 * `spawn_subagent` or `ask_user`). The presence of any of these keys as
 * the FIRST key of a top-level object is a strong signal that the object
 * is tool-call syntax leaking into the UI, not real content.
 */
export const TOOL_CALL_FINGERPRINT_KEYS = new Set<string>([
  'subagent_name',
  'system_instruction',
  'system_prompt',
  'initial_task',
  'tool_access',
]);

/** Virtual tool names that get their own dedicated UI block, not a ToolCallCard. */
export const VIRTUAL_TOOL_NAMES = new Set<string>(['ask_user', 'spawn_subagent']);
