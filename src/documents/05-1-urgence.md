# 🔥 Section 05.1 — Urgence Protocol

![Urgence Protocol](/assets/help/05-1-urgence-banner.jpg)

> Detect high-stakes conversations early and move them to a human with the full context intact.

---

## At a Glance

| Urgence helps you | Owner outcome |
|---|---|
| Detect frustration, human requests, and complex blockers | Important cases stop competing with routine messages |
| Send a reassuring holding reply | The customer knows a person is taking over |
| Preserve the conversation and detected reason | The owner can continue without asking the customer to repeat everything |
| Pause AI during resolution | Human and AI replies never compete |

## How Protocol Control Works

| Control | Behavior |
|---|---|
| **Master switch** | Turns Urgence on or off for the selected Facebook Page |
| **Overview** | Shows the current state and important outcomes |
| **Settings** | Holds thresholds, messages, timing, and safety rules |
| **Save flow** | Keeps edits pending until you save them |
| **Plan limit** | Stops a new activation when your active-protocol allowance is full |
| **Recent Activity** | Shows what acted, why it acted, and when |

💡 Start with the safe values below, review real cases, then tune one setting at a time.

## Every Setting Explained

| Setting | What it means | Safe start |
|---|---|---|
| **Email Dispatch** | Sends urgent-case alerts to the owner email | On, with a monitored address |
| **Trigger Threshold** | Low catches mild frustration; Medium catches clear need; High catches only severe language | Medium |
| **Auto-Reply** | Off, a fixed holding reply, or a context-aware AI reply | Fixed |
| **Fixed / fallback text** | Message used while the owner takes over | Short and reassuring |
| **Auto-Expire** | Resolves stale urgent cases after 0–72 hours; 0 means never | 24 hours |
| **Custom Urgent Prompt** | Optional owner instructions; `{reason}` inserts the detected reason | Leave blank first |
| **Auto-Blacklist** | Automatically blocks a customer when Urgence triggers | Off |
| **Default Mute Duration** | 0–10,080 minutes; 0 waits for owner resolution | 0 |
| **AI Mute Hint** | Suggests a 0–10,080 minute mute; 0 leaves timing to AI judgment | 0 |

Fixed and context-aware holding replies are limited to one every 30 minutes, preventing repeated
reassurance messages from becoming noise.

## Recommended Recipes

| Situation | Recommended setup |
|---|---|
| **Most businesses** | Medium threshold + fixed reply + 24-hour expiry |
| **High-risk support** | Low threshold + monitored email + owner review queue |
| **Small owner-led page** | Medium threshold + no automatic expiry |
| **Strict safety policy** | Keep Auto-Blacklist off; block only after human review |

## Real Facebook Scenario

**Customer:** “This is the third time I ask—let me speak to a person.”

VyxelFlow creates a priority case with the reason and conversation attached. The customer receives
one calm holding reply. You join, resolve the issue, and return the conversation to AI when ready.

## Logs & Transparency

Review the Urgence case state, detected reason, activation time, holding reply, mute status, owner
actions, and resolution. Use **Live Inbox** when you need to inspect or continue the conversation.

---

## Next Step ➜

Protect routine conversations in **[Section 05.2 — Anti-Spam Protocol](05-2-anti-spam.md)**.
