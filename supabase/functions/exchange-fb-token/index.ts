/**
 * Exchange Facebook Short-Lived Token for Long-Lived Token
 * 
 * This keeps the App Secret secure on the server side.
 * Long-lived user tokens last 60 days, and when used to get page tokens,
 * those page tokens are PERMANENT (never expire).
 * 
 * REQUIRED SECRETS (set via Supabase Dashboard > Project Settings > Edge Functions):
 * - FACEBOOK_APP_ID: Your Facebook App ID
 * - FACEBOOK_APP_SECRET: Your Facebook App Secret
 */

import "jsr:@supabase/functions-js/edge-runtime.d.ts";

// Get allowed origins from environment (comma-separated) or use defaults
function getAllowedOrigins(): string[] {
  const envOrigins = Deno.env.get('ALLOWED_ORIGINS') || Deno.env.get('FRONTEND_URL');
  if (envOrigins) {
    return envOrigins.split(',').map((o: string) => o.trim());
  }
  // Default fallback — production + development (both HTTP and HTTPS)
  return [
    'https://vyxelflow.com',
    'https://app.vyxelflow.com',
    'https://www.vyxelflow.com',
    'https://localhost:5173',
    'https://localhost:3000',
    'http://localhost:5173',
    'http://localhost:3000'
  ];
}

// Check if running in development environment
function isDevelopment(): boolean {
  const nodeEnv = Deno.env.get('NODE_ENV');
  const allowLocalhost = Deno.env.get('ALLOW_LOCALHOST');
  return nodeEnv === 'development' || allowLocalhost === 'true';
}

// Check if origin is allowed and return appropriate CORS header value
function getCorsOrigin(requestOrigin: string | null): string {
  const allowed = getAllowedOrigins();
  if (!requestOrigin) return allowed[0] || '';

  // Check exact match in allowlist
  if (allowed.includes(requestOrigin)) {
    return requestOrigin;
  }

  // Allow localhost variants ONLY in development (any port, both HTTP and HTTPS)
  if (requestOrigin.startsWith('http://localhost:') && isDevelopment()) {
    return requestOrigin;
  }
  if (requestOrigin.startsWith('https://localhost:') && isDevelopment()) {
    return requestOrigin;
  }

  // Return first allowed origin as fallback (won't match browser's origin check)
  return allowed[0] || '';
}

function buildCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin');
  return {
    'Access-Control-Allow-Origin': getCorsOrigin(origin),
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  };
}

Deno.serve(async (req: Request) => {
  const corsHeaders = buildCorsHeaders(req);

  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', {
      headers: {
        ...corsHeaders,
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
      }
    });
  }

  // Health check endpoint - only show detailed info in development
  if (req.method === 'GET') {
    const isDev = isDevelopment();

    if (isDev) {
      const appId = Deno.env.get('FACEBOOK_APP_ID');
      const appSecret = Deno.env.get('FACEBOOK_APP_SECRET');

      return new Response(
        JSON.stringify({
          status: 'ok',
          environment: 'development',
          secrets: {
            FACEBOOK_APP_ID: appId ? 'SET' : 'NOT SET',
            FACEBOOK_APP_SECRET: appSecret ? 'SET' : 'NOT SET'
          }
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Production: generic status only
    return new Response(
      JSON.stringify({ status: 'ok' }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  try {
    const body = await req.json();
    const { shortLivedToken } = body;

    console.log('[FB Token] Request received, token provided:', !!shortLivedToken);

    if (!shortLivedToken) {
      console.error('[FB Token] Missing shortLivedToken in request body');
      return new Response(
        JSON.stringify({ error: 'Missing shortLivedToken' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Get secrets from environment
    const appId = Deno.env.get('FACEBOOK_APP_ID');
    const appSecret = Deno.env.get('FACEBOOK_APP_SECRET');

    console.log('[FB Token] Checking secrets - APP_ID exists:', !!appId, 'APP_SECRET exists:', !!appSecret);

    if (!appId || !appSecret) {
      console.error('[FB Token] CRITICAL: Missing FACEBOOK_APP_ID or FACEBOOK_APP_SECRET');
      console.error('[FB Token] Please set these secrets in Supabase Dashboard > Project Settings > Edge Functions');
      return new Response(
        JSON.stringify({
          error: 'Server configuration error - missing Facebook credentials',
          hint: 'Set FACEBOOK_APP_ID and FACEBOOK_APP_SECRET in Supabase Edge Function secrets'
        }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Exchange for long-lived token
    const url = new URL('https://graph.facebook.com/v25.0/oauth/access_token');
    url.searchParams.set('grant_type', 'fb_exchange_token');
    url.searchParams.set('client_id', appId);
    url.searchParams.set('client_secret', appSecret);
    url.searchParams.set('fb_exchange_token', shortLivedToken);

    console.log('[FB Token] Calling Facebook Graph API for token exchange...');

    const response = await fetch(url.toString());
    const responseBody = await response.text();

    console.log('[FB Token] Facebook API response status:', response.status);

    let data: any;
    try {
      data = JSON.parse(responseBody);
    } catch {
      console.error('[FB Token] Non-JSON response from Facebook, status:', response.status, 'body length:', responseBody.length);
      return new Response(
        JSON.stringify({ error: 'Facebook API returned an invalid response' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!response.ok || data.error) {
      console.error('[FB Token] Exchange failed:', {
        status: response.status,
        errorType: data.error?.type,
        errorCode: data.error?.code,
        errorSubcode: data.error?.error_subcode,
        errorMessage: data.error?.message
      });

      return new Response(
        JSON.stringify({
          error: data.error?.message || 'Token exchange failed',
          code: data.error?.code,
          type: data.error?.type
        }),
        { status: response.status || 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Success! Return the long-lived token
    console.log('[FB Token] ✅ Token exchanged successfully! expires_in:', data.expires_in, 'seconds');

    return new Response(
      JSON.stringify({
        access_token: data.access_token,
        token_type: data.token_type,
        expires_in: data.expires_in
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    const errorStack = error instanceof Error ? error.stack : undefined;
    console.error('[FB Token] Unexpected error:', errorMessage, errorStack ? `\nStack: ${errorStack}` : '');

    return new Response(
      JSON.stringify({ error: 'Internal server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
