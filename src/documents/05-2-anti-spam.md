# 🚫 Section 05.2 — Anti-Spam Protocol

![Anti-Spam Protocol](/assets/help/05-2-anti-spam-banner.jpg)

> Keep rapid message bursts and abusive patterns from disrupting useful Messenger conversations.

---

## At a Glance

| Anti-Spam helps you | Owner outcome |
|---|---|
| Recognize repeated symbols, flooding, gibberish, and persistent toxicity | Cleaner customer conversations |
| Combine rapid messages into one coherent turn | One useful reply instead of several disconnected answers |
| Apply a temporary timeout | Repeated abuse is contained without permanent action |

## How It Works

Anti-Spam evaluates behavior and message timing. When **Burst Batching** is active, short messages
sent in quick succession are collected briefly and understood together before VyxelFlow responds.
Temporary timeouts can follow your fixed duration or adapt to severity and recent behavior.

## Every Setting Explained

| Setting | What it means | Safe start |
|---|---|---|
| **Sentiment Guard** | Watches persistent toxic behavior | On |
| **Spam Filter** | Detects repeated symbols, flooding, and gibberish | On |
| **Confidence Threshold** | Sets the certainty required before the filter acts; 10–90% | 70% |
| **Burst Batching** | Waits briefly and combines rapid messages | On |
| **Burst Delay** | 1–10 seconds before processing the batch | 3 seconds |
| **Max Burst Messages** | 2–10 messages; reaching the cap processes immediately | 5 |
| **Let AI Decide** | Lets severity and history choose a 5–120 minute timeout | Off at first |
| **Fixed Timeout** | Temporary mute from 5–120 minutes | 30 minutes |

⚠️ Raise confidence when normal customer messages are being caught. Lower it when obvious spam is
being missed. Make small changes and compare outcomes before adjusting again.

## Recommended Recipes

| Situation | Recommended setup |
|---|---|
| **Everyday customer service** | Both guards on + 70% confidence + 3-second batching |
| **High-volume promotion** | 75% confidence + 5-message cap to reduce false positives |
| **Persistent abuse** | Let AI Decide after reviewing fixed-timeout outcomes |
| **Conversation-first page** | Keep timeouts temporary and review repeat behavior manually |

## Real Facebook Scenario

A customer sends five short messages in three seconds. VyxelFlow combines the burst, understands
the complete request, and sends one coherent answer. A profile repeatedly sending unsafe links and
symbol floods can receive a temporary timeout according to your rules.

## Logs & Transparency

Recent Activity shows the detected pattern, confidence, batching or timeout action, and time. In
Live Inbox, confirm that legitimate multi-message customers still receive a natural response.

---

## Next Step ➜

Add natural conversation touches in **[Section 05.3 — Engagement Protocol](05-3-engagement.md)**.
