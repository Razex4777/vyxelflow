/**
 * Annotator Provider — Kimi K2.6 via VyxelFlow gateway (NVIDIA NIM)
 *
 * PRIMARY annotation provider (NIM free tier: 40 RPM vs Gemini's 15).
 * Calls the api-vyxelflow CF worker's INTERNAL service-to-service route
 * (/v1/internal/chat/completions) with the VYXELFLOW_INTERNAL_SECRET
 * shared secret — same pattern as EDGE_MCP_SECRET / RESUME_SHARED_SECRET.
 * No user API key involved: this is our own service calling our own gateway.
 * Model id uses the full vendor path so the gateway router deterministically
 * picks the NVIDIA NIM path (the bare "kimi-*" alias would be caught by the
 * Kimi reverse-proxy route first).
 */

const GATEWAY_URL = process.env.VYXELFLOW_GATEWAY_URL || 'https://api-vyxelflow.confirmily-mcp.workers.dev';
const KIMI_MODEL = 'moonshotai/kimi-k2.6';
const KIMI_TIMEOUT_MS = 7_000;

interface ChatCompletionResponse {
  choices?: Array<{
    message?: { content?: string | null };
  }>;
  error?: { message?: string } | string;
}

/** Whether the Kimi provider is configured (internal shared secret present) */
export function isKimiAnnotatorAvailable(): boolean {
  return !!process.env.VYXELFLOW_INTERNAL_SECRET;
}

/**
 * Run annotation through Kimi K2.6 (non-streaming, no reasoning).
 * Returns the raw annotated text, or null on any failure — caller falls back.
 */
export async function annotateWithKimi(systemInstruction: string, userPrompt: string): Promise<string | null> {
  const internalSecret = process.env.VYXELFLOW_INTERNAL_SECRET;
  if (!internalSecret) {
    console.warn('[Annotator:Kimi] VYXELFLOW_INTERNAL_SECRET not set, skipping');
    return null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), KIMI_TIMEOUT_MS);

  try {
    const response = await fetch(`${GATEWAY_URL}/v1/internal/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${internalSecret}`,
      },
      body: JSON.stringify({
        model: KIMI_MODEL,
        messages: [
          { role: 'system', content: systemInstruction },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.4,
        max_tokens: 2048,
        stream: false,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      console.warn(`[Annotator:Kimi] Gateway error ${response.status}: ${errText.slice(0, 150)}`);
      return null;
    }

    const data = await response.json() as ChatCompletionResponse;
    const content = data.choices?.[0]?.message?.content?.trim();

    if (!content) {
      console.warn('[Annotator:Kimi] Empty completion');
      return null;
    }

    return content;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      console.warn(`[Annotator:Kimi] Timed out after ${KIMI_TIMEOUT_MS}ms`);
    } else {
      console.warn('[Annotator:Kimi] Error:', err instanceof Error ? err.message : err);
    }
    return null;
  } finally {
    clearTimeout(timer);
  }
}
