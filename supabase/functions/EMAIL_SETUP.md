# Email Infrastructure — Resend + Supabase Edge Functions

## Verified Domain

**`confirmily-dz.com`** — This is the only domain authorized on our Resend account.

## Environment Variables (Supabase Secrets)

| Secret | Description |
|--------|-------------|
| `RESEND_API_KEY` | Resend API key (already set) |
| `RESEND_FROM_EMAIL` | Sender address — defaults to `Vyxel Flow <alerts@confirmily-dz.com>` if not set |

## Email-Sending Edge Functions

All functions use `RESEND_FROM_EMAIL` env var for the `from` address, falling back to `confirmily-dz.com`.

| Function | Purpose | Default Sender |
|----------|---------|---------------|
| `send-urgence-email` | Urgent handover alerts to page admins | `Vyxel Flow <alerts@confirmily-dz.com>` |
| `send-notification-email` | All notification types (messages, billing, system, digest, approval) | `Vyxel Flow <alerts@confirmily-dz.com>` |
| `send-verification` | Email verification codes for signup/login | `Vyxel Flow <noreply@confirmily-dz.com>` |

## How It Works

```
Edge Function → reads RESEND_FROM_EMAIL env var
              → falls back to hardcoded default @confirmily-dz.com
              → POST https://api.resend.com/emails
              → Resend delivers via confirmily-dz.com DNS
```

## Adding a New Email Function

1. Read the sender from env var: `Deno.env.get("RESEND_FROM_EMAIL") || "Vyxel Flow <alerts@confirmily-dz.com>"`
2. Use `RESEND_API_KEY` for auth: `Authorization: Bearer ${Deno.env.get("RESEND_API_KEY")}`
3. POST to `https://api.resend.com/emails`

## Testing Without Verified Domain

If you need to test email sending without a verified domain, set the env var to Resend's test sender:

```bash
npx supabase secrets set RESEND_FROM_EMAIL="onboarding@resend.dev" --project-ref <ref>
```

**Limitation**: `onboarding@resend.dev` can ONLY send to the email address registered on your Resend account.

## Switching to a New Domain

1. Verify the new domain at [resend.com/domains](https://resend.com/domains)
2. Update the Supabase secret: `npx supabase secrets set RESEND_FROM_EMAIL="Vyxel Flow <alerts@newdomain.com>" --project-ref <ref>`
3. Update the hardcoded fallbacks in all 3 edge functions
4. Redeploy: `npx supabase functions deploy <function-name> --project-ref <ref>`

## Resend Account

- Registered email: `***@gmail.com` (see Resend dashboard)
- Verified domain: `confirmily-dz.com`
