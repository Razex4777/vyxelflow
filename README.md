# VyxelFlow

An AI agent that manages a business's social media conversations: Facebook Messenger, Instagram and WhatsApp messages and page comments, answered in the business's own voice, with a dashboard agent for the owner.

## What it does

- Replies to messages and comments with Gemini, using the business's knowledge base, products and tone.
- Behaviour modules ("protocols"): urgent-message alerts, anti-spam, engagement follow-ups, comment-to-DM bridge, comment moderation and a voice-adaptive persona.
- A dashboard agent that answers questions about the page's conversations, draws charts and connects to outside tools through Composio.
- Insights, notifications (email and Telegram), plans and account management.

## Stack

- Frontend: React, Vite, TypeScript, Tailwind CSS, GSAP and Motion.
- Backend: Vercel serverless functions (`api/`) for the Meta webhooks and the dashboard agent.
- Data and auth: Supabase (Postgres migrations in `supabase/migrations`, Edge Functions in `supabase/functions`).
- AI: Google Gemini, with Groq as a fallback for the dashboard agent.

## Getting started

Requirements: Node 18 or newer, a Supabase project, a Gemini API key and a Meta app for the webhooks.

```bash
npm install
cp .env.example .env   # fill in your own keys
npm run dev
```

Apply the database schema with the Supabase CLI (`supabase db push`) and deploy the Edge Functions from `supabase/functions`. Server-side secrets (service role key, Meta app secret, Resend key) belong in Vercel and Supabase secrets, never in `VITE_` variables.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Type-check and build for production |
| `npm run lint` | Lint the project |
| `npm run test:soul` | Integration test for the anticipatory-soul protocol |

## Licence

MIT. See [LICENSE](LICENSE).
