import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { loadConfig } from './config.ts'
import { sendConfirmation } from './email.ts'
import {
  corsHeaders,
  getClientIp,
  hashClientIp,
  isAllowedOrigin,
  parseSubscribeRequest,
  verifyTurnstile,
} from './security.ts'
import type { EmailDeliveryResult, SignupResult } from './types.ts'

// The single public write boundary for both the pricing newsletter block and the
// pre-launch waitlist form. `source` distinguishes them; storage is one table.
const GENERIC_OK = JSON.stringify({ status: 'ok' })

function jsonResponse(body: string, status: number, headers: HeadersInit): Response {
  return new Response(body, { status, headers })
}

async function persistDelivery(
  supabase: ReturnType<typeof createClient>,
  subscriptionId: string,
  delivery: EmailDeliveryResult,
): Promise<void> {
  const values = delivery.ok
    ? {
        confirmation_email_status: 'sent',
        confirmation_sent_at: new Date().toISOString(),
        last_email_error: null,
        resend_email_id: delivery.resendId,
      }
    : {
        confirmation_email_status: 'failed',
        last_email_error: delivery.error?.slice(0, 500) || 'unknown_email_error',
      }

  const { error } = await supabase
    .from('newsletter_subscriptions')
    .update(values)
    .eq('id', subscriptionId)

  if (error) console.error('[newsletter-subscribe] Failed to persist email state', error.message)
}

Deno.serve(async (req: Request) => {
  let config
  try {
    config = loadConfig()
  } catch (error) {
    console.error('[newsletter-subscribe] Configuration error', error instanceof Error ? error.message : error)
    return jsonResponse(JSON.stringify({ error: 'Server configuration error' }), 500, {
      'Content-Type': 'application/json',
    })
  }

  const origin = req.headers.get('origin')
  const headers = corsHeaders(origin, config.allowedOrigins)

  if (!isAllowedOrigin(origin, config.allowedOrigins)) {
    return jsonResponse(JSON.stringify({ error: 'Origin not allowed' }), 403, headers)
  }
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  if (req.method !== 'POST') {
    return jsonResponse(JSON.stringify({ error: 'Method not allowed' }), 405, headers)
  }

  let body
  try {
    body = await parseSubscribeRequest(req)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid request'
    return jsonResponse(JSON.stringify({ error: message }), 400, headers)
  }

  try {
    const clientIp = getClientIp(req)
    const turnstileValid = await verifyTurnstile(
      body.turnstileToken,
      clientIp,
      config.turnstileSecret,
      config.allowedHostnames,
      body.source,
    )
    if (!turnstileValid) {
      return jsonResponse(JSON.stringify({ error: 'Security verification failed' }), 400, headers)
    }

    const ipHash = await hashClientIp(clientIp, config.ipHashSecret)
    const supabase = createClient(config.supabaseUrl, config.serviceRoleKey)

    const { data, error } = await supabase.rpc('insert_newsletter_subscription', {
      p_email: body.email,
      p_ip: ipHash,
      p_source: body.source,
    })

    if (error) {
      console.error('[newsletter-subscribe] Signup RPC failed', error.message)
      return jsonResponse(GENERIC_OK, 200, headers)
    }

    const result = data as SignupResult
    if (result.status !== 'ok' || !result.should_send || !result.id) {
      return jsonResponse(GENERIC_OK, 200, headers)
    }

    const delivery = await sendConfirmation(
      body.email,
      result.id,
      body.source,
      config.resendApiKey,
      config.fromEmail,
    )
    await persistDelivery(supabase, result.id, delivery)

    return jsonResponse(GENERIC_OK, 200, headers)
  } catch (error) {
    console.error('[newsletter-subscribe] Unexpected failure', error instanceof Error ? error.message : error)
    return jsonResponse(GENERIC_OK, 200, headers)
  }
})
