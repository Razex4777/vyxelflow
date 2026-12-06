/**
 * Logger — Structured console logging for Vercel serverless functions.
 *
 * Outputs structured logs via console.* (captured by Vercel runtime logs).
 *
 * Usage:
 *   import { log } from '../utils/logger.js';
 *   log.info('Webhook', 'Message received', { pageId, senderId });
 *   log.error('Gemini', 'Generation failed', { error: err.message });
 *   await log.flush(); // No-op, kept for API compatibility
 */

// ── Types ────────────────────────────────────────────────────────────

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

// ── Console Methods ──────────────────────────────────────────────────

const consoleMethods: Record<LogLevel, (...args: unknown[]) => void> = {
    debug: console.debug,
    info: console.info,
    warn: console.warn,
    error: console.error,
};

// ── Core Logger ──────────────────────────────────────────────────────

function emit(level: LogLevel, module: string, message: string, data?: Record<string, unknown>): void {
    const tag = `[${module}]`;
    const consoleArgs: unknown[] = [tag, message];
    if (data && Object.keys(data).length > 0) consoleArgs.push(data);
    consoleMethods[level](...consoleArgs);
}

// ── Public API ───────────────────────────────────────────────────────

export const log = {
    debug: (module: string, message: string, data?: Record<string, unknown>) =>
        emit('debug', module, message, data),

    info: (module: string, message: string, data?: Record<string, unknown>) =>
        emit('info', module, message, data),

    warn: (module: string, message: string, data?: Record<string, unknown>) =>
        emit('warn', module, message, data),

    error: (module: string, message: string, data?: Record<string, unknown>) =>
        emit('error', module, message, data),

    /** No-op — kept for API compatibility with callers that await log.flush() */
    flush: async (): Promise<void> => {},
};
