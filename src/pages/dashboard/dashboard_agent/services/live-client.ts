/**
 * live-client.ts — Gemini Live API WebSocket Client
 *
 * Manages the bidirectional WebSocket connection to Gemini's Live API.
 * Uses the @google/genai SDK with ephemeral tokens for secure browser-side auth.
 *
 * Features:
 * - Ephemeral token authentication (no API key in browser)
 * - Native audio output with affective dialog
 * - Voice Activity Detection (auto-interruption)
 * - Audio transcription (input + output)
 * - Session resumption across disconnects
 * - Context window compression for long sessions
 * - Proactive audio (AI decides when to respond)
 */

import { GoogleGenAI, Modality } from '@google/genai';
import { executeToolCall } from './mcp-bridge';
import { supabase } from '@/supabase';

// ── Types ──

export type LiveCallStatus = 'idle' | 'connecting' | 'active' | 'reconnecting' | 'error';

export interface LiveCallConfig {
    systemInstruction?: string;
    voiceName?: string;
    temperature?: number;
    thinkingBudget?: number;
    enableAffectiveDialog?: boolean;
    enableProactiveAudio?: boolean;
    /** Model override — defaults to LIVE_MODEL_DEFAULT */
    model?: string;
    /** Callback for voice messages to sync with main chat */
    onVoiceMessage?: (role: 'user' | 'assistant', text: string) => void;
    /** Chat history to provide context to the Live API */
    chatHistory?: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>;
    /** MCP tools to provide to the Live API */
    mcpTools?: Array<{ name: string; description: string; parameters?: Record<string, unknown> }>;
    /** Language for speech recognition (e.g. 'en-US', 'ar-SA') */
    language?: string;
}

export interface LiveCallCallbacks {
    /** Called when audio data is received from Gemini */
    onAudioData: (base64PcmData: string) => void;
    /** Called when output transcription text is received */
    onOutputTranscription: (text: string) => void;
    /** Called when input transcription text is received */
    onInputTranscription: (text: string) => void;
    /** Called on status change */
    onStatusChange: (status: LiveCallStatus) => void;
    /** Called when the model's response is interrupted (VAD) */
    onInterrupted: () => void;
    /** Called on turn completion */
    onTurnComplete: () => void;
    /** Called on error */
    onError: (error: string) => void;
    /** Called on connection close */
    onClose: (reason: string) => void;
}

// Default Live API model — can be overridden via config.model
const LIVE_MODEL_DEFAULT = 'gemini-3.1-flash-live-preview';

// ── Utilities ──

/**
 * Gemini Live API strictly forbids having both `type` and `anyOf` on the same parameter node.
 * This recursively strips `type` if `anyOf` is present.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function cleanMcpParameters(schema: any): any {
    if (!schema || typeof schema !== 'object') return schema;

    const cleaned = { ...schema };

    if (cleaned.anyOf && cleaned.type) {
        delete cleaned.type;
    }

    if (cleaned.properties && typeof cleaned.properties === 'object') {
        const newProps: Record<string, any> = {};
        for (const [key, value] of Object.entries(cleaned.properties)) {
            newProps[key] = cleanMcpParameters(value);
        }
        cleaned.properties = newProps;
    }

    if (cleaned.items && typeof cleaned.items === 'object') {
        cleaned.items = cleanMcpParameters(cleaned.items);
    }

    if (Array.isArray(cleaned.anyOf)) {
        cleaned.anyOf = cleaned.anyOf.map((s: any) => cleanMcpParameters(s));
    }

    // Default to empty object schema if entirely empty
    if (Object.keys(cleaned).length === 0) {
        return { type: 'object', properties: {} };
    }

    return cleaned;
}

// ── Live Client Class ──

interface LiveSession {
    sendRealtimeInput: (input: { audio: { data: string; mimeType: string } }) => void;
    sendClientContent: (content: { turns: string | unknown[]; turnComplete?: boolean }) => void;
    sendToolResponse: (response: { functionResponses: Array<{ id: string; name: string; response: unknown }> }) => void;
    close: () => void;
}

export class GeminiLiveClient {
    private session: LiveSession | null = null;
    private ai: GoogleGenAI | null = null;
    private callbacks: LiveCallCallbacks;
    private config: LiveCallConfig;
    private resumeHandle: string | null = null;
    private keepaliveTimer: ReturnType<typeof setInterval> | null = null;
    private lastMessageTime = 0;
    private accumulatedThinkingText = ''; // Accumulate thinking text before extraction

    constructor(callbacks: LiveCallCallbacks, config: LiveCallConfig = {}) {
        this.callbacks = callbacks;
        this.config = config;
    }

    /**
     * Connect to Gemini Live API using an ephemeral token
     */
    async connect(ephemeralToken: string): Promise<void> {
        this.callbacks.onStatusChange('connecting');

        try {
            // Initialize SDK with ephemeral token as API key
            this.ai = new GoogleGenAI({
                apiKey: ephemeralToken,
                httpOptions: { apiVersion: 'v1alpha' },
            });

            // Build session config
            const sessionConfig: Record<string, unknown> = {
                responseModalities: [Modality.AUDIO],
                // Voice configuration
                speechConfig: {
                    voiceConfig: {
                        prebuiltVoiceConfig: {
                            voiceName: this.config.voiceName || 'Kore',
                        },
                    },
                },
                // Enable audio transcription (empty object per API spec)
                outputAudioTranscription: {},
                inputAudioTranscription: {},
            };

            const builtTools: Array<Record<string, unknown>> = [];

            // NOTE: Google Search tool disabled - it may interfere with transcription
            // builtTools.push({ googleSearch: {} });

            // Add MCP Tools configuration (currently disabled for Live API)
            if (this.config.mcpTools && this.config.mcpTools.length > 0) {
                builtTools.push({
                    functionDeclarations: this.config.mcpTools.map(t => ({
                        name: t.name,
                        description: t.description,
                        parameters: cleanMcpParameters(t.parameters)
                    }))
                });
            }

            // Only assign tools if we have any
            if (builtTools.length > 0) {
                sessionConfig.tools = builtTools;
            }

            // Optional: System instruction
            if (this.config.systemInstruction) {
                // Must be properly wrapped for the API
                sessionConfig.systemInstruction = {
                    parts: [{ text: this.config.systemInstruction }],
                };
            }

            // Connect to Live API
            const session = await this.ai.live.connect({
                model: this.config.model || LIVE_MODEL_DEFAULT,
                config: sessionConfig,
                callbacks: {
                    onopen: () => {
                        console.log('[LiveClient] 🟢 Connected to Gemini Live API');
                        this.callbacks.onStatusChange('active');
                        this.lastMessageTime = Date.now();

                        // Start keepalive — send a tiny silent audio frame every 25s
                        // to prevent the WebSocket from being closed by idle timeout
                        this.startKeepalive();
                    },
                    onmessage: (message) => {
                        this.lastMessageTime = Date.now();
                        console.log('[LiveClient] 📨 Raw message received:', JSON.stringify(message, null, 2));
                        this.handleMessage(message as unknown as Record<string, unknown>);
                    },
                    onerror: (e: { message: string }) => {
                        console.error('[LiveClient] ❌ Error:', e.message);
                        this.callbacks.onError(e.message);
                        this.callbacks.onStatusChange('error');
                    },
                    onclose: (e: { reason: string }) => {
                        console.log('[LiveClient] 🔴 Connection closed:', e.reason);
                        this.callbacks.onClose(e.reason);
                        if (this.session) {
                            this.callbacks.onStatusChange('idle');
                        }
                    },
                },
            });

            this.session = session as unknown as LiveSession;

            // Send chat history if provided (after connection is established)
            if (this.config.chatHistory && this.config.chatHistory.length > 0) {
                console.log(`[LiveClient] 📚 Sending ${this.config.chatHistory.length} messages from chat history`);
                try {
                    this.session.sendClientContent({
                        turns: this.config.chatHistory,
                        turnComplete: false,
                    });
                } catch (err) {
                    console.warn('[LiveClient] Failed to send chat history:', err);
                }
            }
        } catch (err) {
            const errMsg = err instanceof Error ? err.message : 'Connection failed';
            console.error('[LiveClient] Connection error:', errMsg);
            this.callbacks.onError(errMsg);
            this.callbacks.onStatusChange('error');
            throw err;
        }
    }

    /**
     * Handle incoming messages from Gemini Live API
     */
    private handleMessage(message: Record<string, unknown>): void {
        // Handle server content (audio data, text, etc.)
        const serverContent = message.serverContent as Record<string, unknown> | undefined;
        if (serverContent) {
            console.log('[LiveClient] 📦 Server content keys:', Object.keys(serverContent));

            // Check for interruption
            if (serverContent.interrupted) {
                console.log('[LiveClient] ⚡ Interrupted by VAD');
                this.accumulatedThinkingText = ''; // Clear accumulated thinking on interruption
                this.callbacks.onInterrupted();
                return;
            }

            // Check for turn completion
            if (serverContent.turnComplete) {
                console.log('[LiveClient] ✅ Turn complete');

                // Process accumulated thinking text with Groq
                if (this.accumulatedThinkingText.trim()) {
                    console.log('[LiveClient] 🧠 Processing accumulated thinking text...');
                    this.extractTranscriptionFromThinking(this.accumulatedThinkingText);
                    this.accumulatedThinkingText = ''; // Reset
                }

                this.callbacks.onTurnComplete();
                return;
            }

            // Handle model turn (audio output)
            const modelTurn = serverContent.modelTurn as Record<string, unknown> | undefined;
            if (modelTurn?.parts) {
                const parts = modelTurn.parts as Array<Record<string, unknown>>;
                console.log('[LiveClient] 🎵 Model turn parts:', parts.length);
                for (const part of parts) {
                    // Audio data — stream to speaker
                    const inlineData = part.inlineData as Record<string, unknown> | undefined;
                    if (inlineData?.data) {
                        this.callbacks.onAudioData(inlineData.data as string);
                    }

                    // Handle text content (thinking text or actual responses)
                    const isThought = part.thought === true;
                    const textContent = part.text as string | undefined;
                    if (textContent) {
                        if (isThought) {
                            // Accumulate thinking text (will be processed on turn complete)
                            this.accumulatedThinkingText += textContent + '\n';
                            console.log('[LiveClient] 💭 Accumulated thinking text:', textContent.substring(0, 80));
                        } else {
                            // This is actual text response (not thinking)
                            console.log('[LiveClient] 📝 Text response:', textContent.substring(0, 80));
                            this.callbacks.onOutputTranscription(textContent);
                        }
                    }
                }
            }

            // Handle output audio transcription (if API ever sends it)
            const outputTranscription = serverContent.outputTranscription as Record<string, unknown> | undefined;
            if (outputTranscription) {
                console.log('[LiveClient] 🎤 Output transcription object:', outputTranscription);
                if (outputTranscription.text) {
                    console.log('[LiveClient] 🎤 AI transcription text:', outputTranscription.text);
                    this.callbacks.onOutputTranscription(outputTranscription.text as string);
                }
            }

            // Handle input audio transcription (if API ever sends it)
            const inputTranscription = serverContent.inputTranscription as Record<string, unknown> | undefined;
            if (inputTranscription) {
                console.log('[LiveClient] 🎤 Input transcription object:', inputTranscription);
                if (inputTranscription.text) {
                    console.log('[LiveClient] 🎤 User transcription text:', inputTranscription.text);
                    this.callbacks.onInputTranscription(inputTranscription.text as string);
                }
            }
        }

        // Handle session resumption updates
        const sessionResumptionUpdate = message.sessionResumptionUpdate as Record<string, unknown> | undefined;
        if (sessionResumptionUpdate) {
            if (sessionResumptionUpdate.resumable && sessionResumptionUpdate.newHandle) {
                this.resumeHandle = sessionResumptionUpdate.newHandle as string;
                console.log('[LiveClient] 📌 Session resumption handle updated');
            }
        }

        // Handle tool calls (function calling during voice)
        const toolCall = message.toolCall as Record<string, unknown> | undefined;
        if (toolCall) {
            console.log('[LiveClient] 🔧 Tool call received:', toolCall);
            const functionCalls = (toolCall.functionCalls || []) as Array<{ id: string; name: string; args: Record<string, unknown> }>;

            // Execute all requested tools concurrently
            Promise.all(functionCalls.map(async fc => {
                try {
                    console.log(`[LiveClient] Executing tool: ${fc.name}`);
                    const result = await executeToolCall(fc.name, fc.args, ''); // _profileId not used by client 
                    return {
                        id: fc.id,
                        name: fc.name,
                        response: result.isError ? { error: result.content } : { result: result.content }
                    };
                } catch (err) {
                    const errMsg = err instanceof Error ? err.message : String(err);
                    console.error(`[LiveClient] Tool execution failed for ${fc.name}:`, errMsg);
                    return {
                        id: fc.id,
                        name: fc.name,
                        response: { error: `Tool execution failed: ${errMsg}` }
                    };
                }
            })).then(responses => {
                if (this.session && responses.length > 0) {
                    console.log('[LiveClient] 📤 Sending tool responses back to Gemini:', responses);
                    this.session.sendToolResponse({ functionResponses: responses });
                }
            });
        }
    }

    /**
     * Send real-time audio input to Gemini
     */
    sendAudio(base64PcmData: string): void {
        if (!this.session) return;
        try {
            this.session.sendRealtimeInput({
                audio: {
                    data: base64PcmData,
                    mimeType: 'audio/pcm;rate=16000',
                },
            });
        } catch (e) {
            console.warn('[LiveClient] Failed to send audio (websocket might be closed):', e);
        }
    }

    /**
     * Send text message during voice session
     */
    sendText(text: string): void {
        if (!this.session) return;
        try {
            this.session.sendClientContent({
                turns: text,
                turnComplete: true,
            });
        } catch (e) {
            console.warn('[LiveClient] Failed to send text (websocket might be closed):', e);
        }
    }

    /**
     * Extract transcriptions from thinking text using Groq (background processing)
     */
    private async extractTranscriptionFromThinking(thinkingText: string): Promise<void> {
        try {
            // The endpoint now requires the Supabase JWT (same guard as the
            // other dashboard-agent handlers)
            const { data: sessionData } = await supabase.auth.getSession();
            const jwt = sessionData?.session?.access_token;
            if (!jwt) {
                console.error('[LiveClient] Transcription extraction skipped: not authenticated');
                return;
            }

            // Call server-side endpoint to process with Groq
            const response = await fetch('/api/dashboard_agent/extract-transcription', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${jwt}` },
                body: JSON.stringify({ thinkingText }),
            });

            if (!response.ok) {
                console.error('[LiveClient] Transcription extraction failed:', response.status);
                return;
            }

            const data = await response.json();

            // Send extracted messages to callbacks
            if (data.userMessage) {
                console.log('[LiveClient] 🎤 Extracted user message:', data.userMessage.substring(0, 80));
                this.callbacks.onInputTranscription(data.userMessage);
            }

            if (data.assistantMessage) {
                console.log('[LiveClient] 🎤 Extracted assistant message:', data.assistantMessage.substring(0, 80));
                this.callbacks.onOutputTranscription(data.assistantMessage);
            }
        } catch (error) {
            console.error('[LiveClient] Transcription extraction error:', error);
        }
    }

    /**
     * Check if session is connected
     */
    get isConnected(): boolean {
        return this.session !== null;
    }

    /**
     * Get the session resumption handle (for reconnect)
     */
    get sessionHandle(): string | null {
        return this.resumeHandle;
    }

    /**
     * Start keepalive heartbeat — sends a tiny silent PCM frame every 25 seconds
     * to prevent the server from closing the WebSocket due to inactivity.
     * Google's Live API has a ~30s idle timeout if no audio is being sent.
     */
    private startKeepalive(): void {
        this.stopKeepalive();
        // 1 sample of silence = 2 bytes of zeros in Int16 PCM
        const silentFrame = btoa(String.fromCharCode(0, 0));
        this.keepaliveTimer = setInterval(() => {
            // Only send heartbeat if no real audio was sent recently
            if (Date.now() - this.lastMessageTime > 20_000) {
                this.sendAudio(silentFrame);
            }
        }, 25_000);
    }

    /**
     * Stop keepalive heartbeat
     */
    private stopKeepalive(): void {
        if (this.keepaliveTimer) {
            clearInterval(this.keepaliveTimer);
            this.keepaliveTimer = null;
        }
    }

    /**
     * Disconnect from Live API
     */
    disconnect(): void {
        this.stopKeepalive();
        if (this.session) {
            try {
                this.session.close();
            } catch {
                // Silently handle close errors
            }
            this.session = null;
        }
        this.ai = null;
        this.callbacks.onStatusChange('idle');
        console.log('[LiveClient] 📴 Disconnected');
    }
}
