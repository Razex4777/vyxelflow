/**
 * AI-based timeout decision
 * Analyzes conversation history to determine appropriate timeout duration
 */

import { GoogleGenAI } from '@google/genai';
import { getGeminiApiKey } from '../../gemini/key-rotator.js';

const TIMEOUT_DECISION_PROMPT = `You are analyzing a user's conversation history to determine an appropriate timeout duration.

The user has been flagged for spam behavior (repetitive messages, gibberish, excessive emojis, etc.)

Based on the conversation history below, decide how long this user should be temporarily muted.

Consider:
1. **Severity**: How bad was the spam? (mild annoyance vs aggressive flooding)
2. **Frequency**: How often did they spam? (one message vs continuous)
3. **Context**: Were they frustrated customers or just trolling?
4. **Intent**: Did they seem malicious or just impatient?

IMPORTANT: Respond with ONLY a JSON object in this exact format:
{
  "timeout_minutes": <number between 5 and 120>,
  "severity": "mild" | "moderate" | "severe",
  "reason": "<brief explanation for your decision>"
}

Examples:
- Mild (5-15 min): User sent "hello???" multiple times waiting for response
- Moderate (20-45 min): User flooded chat with emojis or random characters
- Severe (60-120 min): User sent aggressive spam or appears to be a bot

CONVERSATION HISTORY:
`;

export interface TimeoutDecision {
    timeout_minutes: number;
    severity: 'mild' | 'moderate' | 'severe';
    reason: string;
}

/**
 * Ask AI to analyze conversation history and decide timeout duration
 */
export async function getAITimeoutDecision(
    chatHistory: Array<{ role: 'user' | 'assistant'; message: string; timestamp?: string }>
): Promise<TimeoutDecision> {
    try {
        const apiKey = getGeminiApiKey();
        if (!apiKey) {
            console.warn('[AI Timeout] No API key, using default timeout');
            return { timeout_minutes: 30, severity: 'moderate', reason: 'Default timeout (no API key)' };
        }

        const ai = new GoogleGenAI({ apiKey });

        // Format conversation history
        const historyText = chatHistory
            .slice(-20) // Last 20 messages for context
            .map((msg) => {
                const time = msg.timestamp ? `[${msg.timestamp}]` : '';
                return `${time} ${msg.role.toUpperCase()}: ${msg.message}`;
            })
            .join('\n');

        const fullPrompt = TIMEOUT_DECISION_PROMPT + historyText;

        const response = await ai.models.generateContent({
            model: 'gemini-3.5-flash-lite',
            contents: fullPrompt
        });

        const text = response.text?.trim() || '';

        // Extract JSON from response
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
            console.warn('[AI Timeout] No JSON in response, using default');
            return { timeout_minutes: 30, severity: 'moderate', reason: 'Could not parse AI response' };
        }

        const decision = JSON.parse(jsonMatch[0]) as TimeoutDecision;

        // Runtime validation for severity
        const ALLOWED_SEVERITIES = ['mild', 'moderate', 'severe'];
        const validatedSeverity = (decision.severity && ALLOWED_SEVERITIES.includes(decision.severity))
            ? decision.severity
            : 'moderate';

        // Validate and clamp values
        const clampedMinutes = Math.max(5, Math.min(120, decision.timeout_minutes || 30));

        console.log(`[AI Timeout] Decision: ${clampedMinutes} min (${validatedSeverity}) - ${decision.reason}`);

        return {
            timeout_minutes: clampedMinutes,
            severity: validatedSeverity,
            reason: decision.reason || 'AI-analyzed timeout'
        };
    } catch (err) {
        console.error('[AI Timeout] Error:', err);
        return { timeout_minutes: 30, severity: 'moderate', reason: 'Error in AI analysis, using default' };
    }
}
