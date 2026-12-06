/**
 * Burst Message Handler
 * Implements debounce logic for rapid message batching
 * 
 * How it works:
 * 1. First message arrives → Start timer (burst_delay_seconds)
 * 2. More messages arrive → Reset timer, accumulate messages
 * 3. Timer expires OR max_burst_messages reached → Process all messages together
 */

import { maskPsid } from '../../utils/privacy.js';

interface BurstEntry {
    messages: Array<{ text: string; timestamp: Date; mid: string | null }>;
    timer: ReturnType<typeof setTimeout> | null;
    resolveCallbacks: Array<((combinedText: string | null) => void)>;
}

const burstQueue = new Map<string, BurstEntry>();

/**
 * Add a message to the burst queue
 * Returns a promise that resolves when the burst is ready to process
 * The resolved value is the combined message text
 */
export function addToBurstQueue(
    pageId: string,
    senderId: string,
    messageText: string,
    messageMid: string | null,
    burstDelaySeconds: number,
    maxBurstMessages: number
): Promise<string | null> {
    const key = `${pageId}:${senderId}`;

    return new Promise((resolve) => {
        const existing = burstQueue.get(key);

        if (existing) {
            // Add to existing burst
            existing.messages.push({
                text: messageText,
                timestamp: new Date(),
                mid: messageMid
            });

            // Clear existing timer and reset
            if (existing.timer) {
                clearTimeout(existing.timer);
            }

            // Push to resolve callbacks array
            existing.resolveCallbacks.push(resolve);

            // Check if max burst messages reached
            if (existing.messages.length >= maxBurstMessages) {
                console.log(`[Burst] Max messages (${maxBurstMessages}) reached for ${maskPsid(senderId)}, processing now`);
                processBurst(key);
                return;
            }

            // Reset timer
            existing.timer = setTimeout(() => {
                processBurst(key);
            }, burstDelaySeconds * 1000);

        } else {
            // First message in burst
            const entry: BurstEntry = {
                messages: [{
                    text: messageText,
                    timestamp: new Date(),
                    mid: messageMid
                }],
                timer: null,
                resolveCallbacks: [resolve]
            };

            burstQueue.set(key, entry);

            // Start timer
            entry.timer = setTimeout(() => {
                processBurst(key);
            }, burstDelaySeconds * 1000);
        }
    });
}

/**
 * Process a burst and combine messages
 */
function processBurst(key: string): void {
    const entry = burstQueue.get(key);
    if (!entry) return;

    // Clear timer if exists
    if (entry.timer) {
        clearTimeout(entry.timer);
    }

    // Combine messages
    const messageCount = entry.messages.length;
    let combinedText: string;

    if (messageCount === 1) {
        // Single message, no burst marker needed
        combinedText = entry.messages[0].text;
    } else {
        // Multiple messages - add burst marker for AI context
        const marker = `[🔄 BURST: ${messageCount} messages combined]\n`;
        combinedText = marker + entry.messages.map(m => m.text).join('\n');
    }

    console.log(`[Burst] Processing ${messageCount} message(s) for key ${maskPsid(key)}`);

    // Resolve all promises with combined text
    entry.resolveCallbacks.forEach(cb => cb(combinedText));

    // Clean up
    burstQueue.delete(key);
}

/**
 * Check if there's a pending burst for a user
 */
export function hasPendingBurst(pageId: string, senderId: string): boolean {
    return burstQueue.has(`${pageId}:${senderId}`);
}

/**
 * Cancel a pending burst (e.g., if user is blacklisted)
 */
export function cancelBurst(pageId: string, senderId: string): void {
    const key = `${pageId}:${senderId}`;
    const entry = burstQueue.get(key);

    if (entry) {
        if (entry.timer) {
            clearTimeout(entry.timer);
        }
        // Settle pending promises with null or a cancellation marker
        entry.resolveCallbacks.forEach(cb => cb(null));

        burstQueue.delete(key);
        console.log(`[Burst] Cancelled burst for ${maskPsid(senderId)}`);
    }
}

/**
 * Get burst stats for debugging
 */
export function getBurstStats(): { activeQueues: number; keys: string[] } {
    return {
        activeQueues: burstQueue.size,
        keys: Array.from(burstQueue.keys())
    };
}
