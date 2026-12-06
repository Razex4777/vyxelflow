import type { SignupSource } from './types.ts'

export function getConfirmationSubject(source: SignupSource): string {
  return source === 'waitlist'
    ? "You're on the Vyxel Flow launch list"
    : "You're subscribed to the Vyxel Flow newsletter"
}

export function getConfirmationHtml(source: SignupSource): string {
  const isWaitlist = source === 'waitlist'
  const heading = isWaitlist ? "You're officially on the list." : "You're subscribed."
  const intro = isWaitlist
    ? "Thanks for joining us early. We're building an AI teammate that turns Messenger conversations into calm, coordinated business operations."
    : "Thanks for subscribing. We'll send you product updates, AI strategies, and actionable insights — no noise."
  const nextTitle = isWaitlist ? 'What happens next?' : 'What to expect'
  const nextBody = isWaitlist
    ? "We'll email you when Vyxel Flow is ready to launch. Early members will be the first to see what we've been cooking."
    : 'One coordinated agent for comments, DMs, protocols, moderation and tools — we&rsquo;ll show you what it can do.'
  const footer = isWaitlist
    ? 'You received this because you joined the Vyxel Flow pre-launch waitlist at vyxelflow.com.'
    : 'You received this because you subscribed to the Vyxel Flow newsletter at vyxelflow.com.'

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${getConfirmationSubject(source)}</title>
</head>
<body style="margin:0;background:#080b0a;color:#f4f7f5;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#080b0a;padding:32px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#101512;border:1px solid #263028;border-radius:24px;overflow:hidden;">
          <tr>
            <td style="padding:34px 36px 20px;">
              <div style="font-size:13px;letter-spacing:.18em;text-transform:uppercase;color:#c4f500;font-weight:800;">Vyxel Flow</div>
              <h1 style="margin:24px 0 14px;font-size:34px;line-height:1.1;letter-spacing:-.03em;color:#ffffff;">${heading}</h1>
              <p style="margin:0;color:#aab5ad;font-size:16px;line-height:1.7;">${intro}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 36px 30px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#151d17;border:1px solid #2b382e;border-radius:18px;">
                <tr><td style="padding:22px 24px;color:#eef4ef;font-size:15px;line-height:1.65;">
                  <strong style="color:#c4f500;">${nextTitle}</strong><br>
                  ${nextBody}
                </td></tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:0 36px 36px;color:#78837b;font-size:12px;line-height:1.6;">
              ${footer}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}
