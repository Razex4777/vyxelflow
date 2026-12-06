// 127.0.0.1 is a DIFFERENT browser origin from localhost even though both resolve
// to the same machine, and vite-plugin-mkcert serves dev over https while
// `strictPort: false` lets the port drift to 5174+ when 5173 is taken. Any of
// those combinations produce an origin the browser must have explicitly allowed,
// otherwise the CORS preflight 403s and the fetch fails with a bare
// "Failed to fetch" that looks nothing like an origin problem.
const DEV_HOSTS = ['localhost', '127.0.0.1']
const DEV_PORTS = ['5173', '5174', '5175', '4173']
const DEV_ORIGINS = DEV_HOSTS.flatMap((host) =>
  DEV_PORTS.flatMap((port) => [`https://${host}:${port}`, `http://${host}:${port}`]),
)

// Every subdomain the SPA is served from is its own browser origin. app. and
// help. run the same React bundle (and therefore the same signup forms), so
// omitting them 403s the CORS preflight and the form dies with "Failed to fetch".
const PROD_HOSTS = [
  'vyxelflow.com',
  'www.vyxelflow.com',
  'app.vyxelflow.com',
  'help.vyxelflow.com',
]

const DEFAULT_ORIGINS = [
  ...PROD_HOSTS.map((host) => `https://${host}`),
  ...DEV_ORIGINS,
]

// Turnstile reports the hostname the widget was solved on — no scheme, no port —
// so this list must track PROD_HOSTS or a valid token gets rejected downstream.
const DEFAULT_HOSTNAMES = [...PROD_HOSTS, 'localhost', '127.0.0.1']

function splitEnvList(name: string, fallback: string[]): string[] {
  const value = Deno.env.get(name)
  return value
    ? value.split(',').map((item) => item.trim()).filter(Boolean)
    : fallback
}

function requiredEnv(name: string): string {
  const value = Deno.env.get(name)?.trim()
  if (!value) throw new Error(`Missing ${name}`)
  return value
}

export interface SubscribeConfig {
  allowedHostnames: Set<string>
  allowedOrigins: Set<string>
  fromEmail: string
  ipHashSecret: string
  resendApiKey: string
  serviceRoleKey: string
  supabaseUrl: string
  turnstileSecret: string
}

export function loadConfig(): SubscribeConfig {
  return {
    allowedHostnames: new Set(splitEnvList('TURNSTILE_ALLOWED_HOSTNAMES', DEFAULT_HOSTNAMES)),
    allowedOrigins: new Set(splitEnvList('WAITLIST_ALLOWED_ORIGINS', DEFAULT_ORIGINS)),
    fromEmail: Deno.env.get('RESEND_FROM_EMAIL')?.trim()
      || 'Vyxel Flow <launch@vyxelflow.com>',
    // Its own secret, never the Turnstile one: a key used to authenticate to
    // Cloudflare must not double as the HMAC key protecting subscriber IPs.
    // Rotating one would otherwise silently change the other's hashes.
    ipHashSecret: requiredEnv('WAITLIST_IP_HASH_SECRET'),
    resendApiKey: requiredEnv('RESEND_API_KEY'),
    serviceRoleKey: requiredEnv('SUPABASE_SERVICE_ROLE_KEY'),
    supabaseUrl: requiredEnv('SUPABASE_URL'),
    turnstileSecret: requiredEnv('TURNSTILE_SECRET_KEY'),
  }
}
