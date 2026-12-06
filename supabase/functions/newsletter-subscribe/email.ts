import { getConfirmationHtml, getConfirmationSubject } from './template.ts'
import type { EmailDeliveryResult, SignupSource } from './types.ts'

const RESEND_TIMEOUT_MS = 12_000

export async function sendConfirmation(
  email: string,
  subscriptionId: string,
  source: SignupSource,
  resendApiKey: string,
  fromEmail: string,
): Promise<EmailDeliveryResult> {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), RESEND_TIMEOUT_MS)

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `${source}-confirmation/${subscriptionId}`,
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [email],
        subject: getConfirmationSubject(source),
        html: getConfirmationHtml(source),
      }),
      signal: controller.signal,
    })

    if (!response.ok) {
      console.error('[newsletter-subscribe] Resend rejected confirmation', response.status)
      return { ok: false, error: `resend_status_${response.status}` }
    }

    const result = await response.json() as { id?: unknown }
    if (typeof result.id !== 'string' || !result.id) {
      return { ok: false, error: 'resend_missing_id' }
    }
    return { ok: true, resendId: result.id }
  } catch (error) {
    const errorName = error instanceof Error ? error.name : 'unknown'
    console.error('[newsletter-subscribe] Confirmation request failed', errorName)
    return { ok: false, error: errorName === 'AbortError' ? 'resend_timeout' : 'resend_request_failed' }
  } finally {
    clearTimeout(timeoutId)
  }
}
