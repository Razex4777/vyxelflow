# 🛡️ Section 05.7 — Comment Moderation

![Comment Moderation](/assets/help/05-7-comment-moderation-banner.jpg)

> Apply clear, layered Facebook comment rules while keeping every permanent action deliberate.

---

## Action Safety First

| Action | What happens |
|---|---|
| **Hide** | Removes the comment from ordinary public view and remains reversible |
| **Flag** | Leaves the comment visible and marks it for owner review |
| **Delete** | Permanently removes the comment when Facebook permits it |
| **Ban** | Blocks the profile from your Page according to your repeat-offender rule |

⚠️ Begin with **Hide** or **Flag**. Use Delete or Ban only when your policy and review process are
mature enough for permanent actions.

## Every Moderation Layer

| Layer | Main settings | Safe start |
|---|---|---|
| **Keyword Filter** | Banned words + Hide/Delete/Flag | On + Hide |
| **AI Toxicity** | 50–100% confidence; profanity, hate, spam, threats, scams; custom rules up to 1,000 characters | On, 70%, Hide |
| **PII Protection** | Phone, email, links; per-rule action; allowed domains | Phone/email on, links off |
| **Spam Patterns** | Caps over 85%, 5+ emoji flood, character spam, short gibberish | Defaults, Hide |
| **Allowlist** | Trusted Facebook users bypass moderation | Add staff and trusted partners |
| **Admin Alerts** | Notify on every moderation action | On |
| **Offender Education** | Optional private explanation, up to 500 characters | Off until wording is approved |
| **Repeat Offenders** | Strike window 1–90 days; force Hide/Delete/Ban thresholds | 14 days; review before Ban |
| **Coordinated Spam** | 15–300 second window, 2–10 matching accounts, mass action | 60 seconds / 4 accounts |
| **Attachment Guard** | Hard-rule Image, Video, Sticker, or GIF action | Off unless your policy is strict |
| **Media Moderation** | Scan selected media for unsafe visuals; 50–95% confidence | Off, then test at 75% |

## Recommended Recipes

| Situation | Recommended setup |
|---|---|
| **Safe first launch** | Keyword + Toxicity at 70% + Hide + Admin Alerts |
| **Community page** | Add trusted-user allowlist before stronger automation |
| **Scam campaign** | Coordinated Spam at 60 seconds / 4 accounts + Hide |
| **Sensitive brand** | PII phone/email protection + approved domains + Flag review |
| **Media-heavy page** | Test Media Moderation at 75% before automatic action |

## Real Facebook Scenario

Four accounts post near-identical scam comments within one minute. Coordinated Spam recognizes the
cluster and applies your selected mass action while preserving the activity for review.

## Logs & Transparency

The moderation overview shows active layers, confidence, actions, allowlist, and alerts. Review
Recent Activity to see the matched rule and outcome. Audit Delete and Ban actions most closely.

---

## Next Step ➜

Shape the foundation beneath every protocol in **[Section 05.8 — Core AI Replies](05-8-core-ai-replies.md)**.
