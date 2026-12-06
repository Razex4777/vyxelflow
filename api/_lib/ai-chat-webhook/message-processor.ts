/**
 * Message Processor - Re-export from modular structure
 * 
 * This file maintains backwards compatibility.
 * All logic has been moved to ./message-processing/ folder.
 */

export {
  processMessage,
  buildLogMessage,
  checkAutoBlacklist,
  generateQuickRepliesIfEnabled,
  buildTTSContext
} from './message-processing/index.js';

export type {
  ToolCall,
  ToolHandlerContext
} from './message-processing/types.js';
