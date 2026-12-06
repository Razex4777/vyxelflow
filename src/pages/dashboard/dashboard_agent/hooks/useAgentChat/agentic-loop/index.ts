/**
 * agentic-loop — public surface
 *
 * Re-exports the core orchestration entry point so existing imports
 * (`from './agentic-loop'`) continue to resolve unchanged. Internals
 * are split across sibling modules for readability and to keep each
 * file under the 500-line ceiling.
 *
 * File map:
 *   - constants.ts            → tunables (max depth, fingerprint keys)
 *   - text-sanitizers.ts      → strip leaked tool-call/result syntax
 *   - stream-resolver.ts      → pick gemini vs vyxelflow client
 *   - fingerprint.ts          → duplicate tool-call detection
 *   - stream-callbacks.ts     → segment-aware onChunk/onToolCallDetected
 *   - execute-normal-tools.ts → MCP tool execution + approval/setup gates
 *   - loop.ts                 → think → act → think → act orchestration
 */

export { runAgenticLoop } from './loop';
