import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const MAX_BYTES = 10 * 1024 * 1024; // 10MB limit
const TIMEOUT_MS = 30000; // 30 seconds

serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', {
            headers: {
                'Access-Control-Allow-Origin': '*',
                'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
            }
        });
    }

    try {
        const body = await req.json();
        const { url } = body;
        if (!url) return new Response('Missing URL', { status: 400 });

        // SSRF Protection: Validate URL before fetching
        let parsedUrl: URL;
        try {
            parsedUrl = new URL(url);
        } catch {
            return new Response('Invalid URL', { status: 400 });
        }

        // Only allow http/https protocols
        if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
            return new Response('Invalid URL protocol', { status: 400 });
        }

        // Reject IP addresses (prevent SSRF to internal networks)
        const hostname = parsedUrl.hostname;
        if (/^[\d\.:]+$/.test(hostname) || hostname.includes('localhost') || hostname.includes('127.0.0.1') || hostname.includes('169.254')) {
            return new Response('Invalid URL hostname', { status: 400 });
        }

        // Only allow Facebook CDN domains (exact match or proper subdomain)
        const allowedDomains = ['fbcdn.net', 'facebook.com', 'facebook.net'];
        const isAllowed = allowedDomains.some(domain => 
            hostname === domain || hostname.endsWith('.' + domain)
        );
        if (!isAllowed) {
            return new Response('Unauthorized domain', { status: 400 });
        }

        console.log(`[Proxy] Fetching: ${url.substring(0, 100)}...`);

        // Timeout and size guard
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);

        try {
            const res = await fetch(url, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                    'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
                    'Accept-Language': 'en-US,en;q=0.9',
                },
                signal: controller.signal
            });

            clearTimeout(timeoutId);

            if (!res.ok) {
                console.error(`[Proxy] Fetch failed: ${res.status}`);
                return new Response(`Fetch failed: ${res.status}`, { status: res.status });
            }

            // Stream response with byte limit enforcement
            const reader = res.body?.getReader();
            if (!reader) {
                return new Response('No response body', { status: 500 });
            }

            const chunks: Uint8Array[] = [];
            let totalBytes = 0;

            try {
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;

                    totalBytes += value.byteLength;
                    if (totalBytes > MAX_BYTES) {
                        console.error(`[Proxy] Response exceeds ${MAX_BYTES} bytes`);
                        reader.cancel();
                        return new Response('Response too large', { status: 413 });
                    }
                    chunks.push(value);
                }
            } finally {
                reader.releaseLock();
            }

            // Combine chunks
            const combined = new Uint8Array(totalBytes);
            let offset = 0;
            for (const chunk of chunks) {
                combined.set(chunk, offset);
                offset += chunk.byteLength;
            }

            const contentType = res.headers.get('content-type') || 'image/jpeg';

            // Chunked base64
            let binary = '';
            const chunkSize = 8192;
            for (let i = 0; i < combined.length; i += chunkSize) {
                const chunk = combined.slice(i, i + chunkSize);
                binary += String.fromCharCode(...chunk);
            }
            const base64 = btoa(binary);

            return new Response(JSON.stringify({
                base64,
                mimeType: contentType,
                size: totalBytes
            }), {
                headers: {
                    'Content-Type': 'application/json',
                    'Access-Control-Allow-Origin': '*'
                }
            });

        } catch (fetchErr) {
            clearTimeout(timeoutId);
            if (fetchErr instanceof Error && fetchErr.name === 'AbortError') {
                console.error(`[Proxy] Request timeout after ${TIMEOUT_MS}ms`);
                return new Response('Request timeout', { status: 408 });
            }
            throw fetchErr;
        }

    } catch (err) {
        console.error(`[Proxy] Error:`, err);
        return new Response(err instanceof Error ? err.message : 'Unknown error', { status: 500 });
    }
});
