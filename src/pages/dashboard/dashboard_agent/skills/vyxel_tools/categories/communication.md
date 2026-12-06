# 📨 Customer Communication & Engagement (6 tools)

The Customer Communication tools are your primary means of interacting with users on messaging channels (Messenger, Instagram, etc.). They let you read history, check engagement, and send text/media in both 1-on-1 and bulk scenarios.

## 🌟 Best Practices & Pro Tips
- **Name Collision:** Names like "Ahmed" or "Sarah" will almost certainly return multiple results. **Always** check `vyxel_search_customers` first and if unsure, present the matches to the owner before sending a message.
- **Action Chaining:** If the owner says, "Check what John said about the refund and tell him it's processed", you should chain: `vyxel_search_customers` -> `vyxel_read_conversation` -> `vyxel_send_message`.
- **Engagement Limits (24h Window):** Meta restricts messaging. If a user hasn't messaged in 24 hours, normal messages (`RESPONSE` tag) fail. The system automatically falls back to the `HUMAN_AGENT` tag (which grants a 7-day window). But if it's past 7 days, sending will fail. Be prepared to explain this constraint to the owner.

---

## 🛠️ Tools Detail

### 1. `vyxel_send_message`
Sends a text message via Messenger/Instagram. Supports single OR bulk modes.

- **Single Mode (1-on-1):** Provide `customer` (Name/PSID) and `message`.
  *Example:* "Tell Ahmed his order shipped."
- **Bulk Mode (Broadcast):** Provide `mode="bulk"`, `message`, `page_id`. Use `filter` to target specific audiences (`recent` = 7 days, `active` = 30 days, `list` = provide `psids` array).
  *Example:* "Send a 20% off coupon to all active users." -> `{"mode":"bulk", "message":"Here is 20% off!", "page_id":"<id>", "filter":"active"}`
  *Pro Tip:* Bulk sending is powerful. Always confirm the exact broadcast text with the owner before firing off messages to 50 people.
- **🚨 MEDIA AWARENESS (CRITICAL):** If the owner provides a media file (image/video/audio) in the chat and says "send this message", **DO NOT USE THIS TOOL!** You MUST extract the `https://...` media URL from the chat and use **`vyxel_send_media`** instead!

---

### 2. `vyxel_send_media`
Sends an image, video, audio, or file attachment.

- **Parameters:** `customer_name`, `media_url` (must be public), `media_type`.
- **Media Upload Flow Context:** When the owner drags and drops a file into the dashboard chat, the UI parses it and uploads it to Supabase storage. It's instantly embedded in the owner's message as a markdown link (e.g., `[Image](https://.../img.jpg)`).
  *Best Practice:* Parse that URL and use it directly for `media_url`. Never ask the owner for the URL if they just uploaded the file.

---

### 3. `vyxel_search_customers`
Finds users by name across all connected pages.

- **Parameters:** `name`, `limit`.
- **Usage:** Essential step before any targeted action. Returns name, PSID (Page Scoped ID), profile picture URL, message count, platform, and last seen timestamp.

---

### 4. `vyxel_list_recent_customers`
Fetches a list of the most recently active customers.

- **Usage:** "Who did we talk to today?" -> use this tool to list the recent interactions, ordered by `last_message_at`. You can preview the latest messages to give the owner a quick summary.

---

### 5. `vyxel_read_conversation`
Retrieves the full chat history transcript for a specific customer.

- **Parameters:** `customer_name`, `limit`.
- **Usage:** Essential for context gathering. When a customer escalates or the owner needs a summary, fetch the history. Note: The history includes AI bot replies, human agent replies, and the customer's messages.
  *Example:* "Summarize my chat history with Mohammed." -> search customer -> read conversation -> provide bulleted summary.

---

### 6. `vyxel_get_engagement_status`
Checks the CRM status pipeline of a customer.

- **Returns:** Information like `conversation_status` (open, resolved, handed-over), `follow_up_count`, `converted_at`, `finished_at`.
- **Usage:** Use this when the owner asks about conversion metrics or whether a lead has been followed up on.
  *Example:* "Did Sarah convert?" -> get engagement status.
