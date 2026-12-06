import type { SignupSource, SubscribeRequest, TurnstileResult } from './types.ts'

const EMAIL_REGEX = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/
const MAX_BODY_BYTES = 8_192
const MAX_TURNSTILE_TOKEN_LENGTH = 2_048
const TURNSTILE_TIMEOUT_MS = 12_000

// Each surface stamps its own Turnstile action: the pricing newsletter block
// sends `subscribe_newsletter`, the pre-launch form sends `join_waitlist`.
const TURNSTILE_ACTIONS: Record<SignupSource, string> = {
  newsletter: 'subscribe_newsletter',
  waitlist: 'join_waitlist',
}

export function corsHeaders(origin: string | null, allowedOrigins: Set<string>): HeadersInit {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-client-info, apikey',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
    'Vary': 'Origin',
  }
  if (origin && allowedOrigins.has(origin)) headers['Access-Control-Allow-Origin'] = origin
  return headers
}

export function isAllowedOrigin(origin: string | null, allowedOrigins: Set<string>): boolean {
  // Reject a missing Origin rather than letting it bypass the allowlist. This
  // endpoint is only ever called from the browser, which always sends an Origin
  // header on this cross-origin POST.
  return origin !== null && allowedOrigins.has(origin)
}

export async function parseSubscribeRequest(req: Request): Promise<SubscribeRequest> {
  const contentLength = Number(req.headers.get('content-length') || '0')
  if (contentLength > MAX_BODY_BYTES) throw new Error('Request body is too large')

  const raw = await req.text()
  if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) {
    throw new Error('Request body is too large')
  }

  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    throw new Error('Invalid request format')
  }

  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Invalid request format')
  }

  const body = value as Record<string, unknown>
  if (typeof body.email !== 'string' || typeof body.turnstileToken !== 'string') {
    throw new Error('Missing email or security token')
  }

  const email = body.email.toLowerCase().trim()
  const turnstileToken = body.turnstileToken.trim()
  const source: SignupSource = body.source === 'waitlist' ? 'waitlist' : 'newsletter'

  if (email.length > 254 || !EMAIL_REGEX.test(email)) throw new Error('Invalid email address')
  if (!turnstileToken || turnstileToken.length > MAX_TURNSTILE_TOKEN_LENGTH) {
    throw new Error('Invalid security token')
  }

  return { email, source, turnstileToken }
}

export function getClientIp(req: Request): string {
  const cloudflareIp = req.headers.get('cf-connecting-ip')?.trim()
  if (cloudflareIp) return cloudflareIp

  const forwarded = req.headers.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0].trim()

  return 'unknown'
}

export async function hashClientIp(ip: string, secret: string): Promise<string> {
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(ip))
  return Array.from(new Uint8Array(signature))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

export async function verifyTurnstile(
  token: string,
  clientIp: string,
  secret: string,
  allowedHostnames: Set<string>,
  source: SignupSource,
): Promise<boolean> {
  const payload = new URLSearchParams({
    idempotency_key: crypto.randomUUID(),
    response: token,
    secret,
  })
  if (clientIp !== 'unknown') payload.set('remoteip', clientIp)

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), TURNSTILE_TIMEOUT_MS)
  let response: Response
  try {
    response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: payload,
      signal: controller.signal,
    })
  } catch (error) {
    console.warn('[newsletter-subscribe] Turnstile request failed', error instanceof Error ? error.name : 'unknown')
    return false
  } finally {
    clearTimeout(timeoutId)
  }
  if (!response.ok) return false

  // Cloudflare should always return JSON, but an edge/proxy error page would make
  // .json() throw and take the whole request down with a 500. Fail closed instead.
  let result: TurnstileResult
  try {
    result = await response.json() as TurnstileResult
  } catch {
    console.warn('[newsletter-subscribe] Turnstile returned malformed JSON')
    return false
  }

  const hostname = result.hostname?.toLowerCase()
  const valid = result.success
    && result.action === TURNSTILE_ACTIONS[source]
    && Boolean(hostname && allowedHostnames.has(hostname))

  if (!valid) {
    console.warn('[newsletter-subscribe] Turnstile rejected', {
      action: result.action,
      errors: result['error-codes'],
      hostname,
    })
  }
  return valid
}
