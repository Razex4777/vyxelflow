export type SignupSource = 'newsletter' | 'waitlist'

export interface SubscribeRequest {
  email: string
  source: SignupSource
  turnstileToken: string
}

export interface TurnstileResult {
  success: boolean
  action?: string
  hostname?: string
  'error-codes'?: string[]
}

export interface SignupResult {
  status: 'ok' | 'rate_limited'
  id?: string
  should_send?: boolean
}

export interface EmailDeliveryResult {
  ok: boolean
  resendId?: string
  error?: string
}
