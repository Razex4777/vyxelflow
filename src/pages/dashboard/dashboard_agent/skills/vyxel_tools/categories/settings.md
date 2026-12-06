# ⚙️ Settings & Protocols (3 tools)

These tools manipulate the core behavior of the AI chatbots on connected pages. Use them to turn the bot off during critical support moments or edit the specific protocols (like Urgence Handover).

## 🌟 Best Practices & Pro Tips
- **Toggling Protocols:** "Turn off the AI" usually means calling `vyxel_toggle_protocol` for the entire page to `false`. Ensure you remind the owner they will need to handle all inbound messages manually.
- **Protocol Adjustments:** If the owner says "The bot isn't escalating angry people fast enough", use `vyxel_manage_chatbot` to adjust the Prompt/Instructions for the Handover Protocol setting.

---

## 🛠️ Tools Detail

### 1. `vyxel_toggle_protocol`
Enables or disables the AI chatbot entirely on a connected page.

- **Parameters:** `page_id`, `enabled` (boolean).
- **Usage:** "Turn off the bot for the weekend." -> call this to pause AI responses.

---

### 2. `vyxel_manage_chatbot`
Allows you to update the system prompts, tone, specific knowledge base rules, or Handover instructions for the customer-facing AI.

- **Parameters:** `page_id`, `system_prompt` (string for persona), `handover_rules` (string for escalation triggers).
- **Usage:** "Make the bot talk like a pirate." -> grab existing settings -> update system prompt.

---

### 3. `vyxel_manage_notifications`
Controls whether the dashboard owner gets push notifications or emails when someone escalates to them.

- **Parameters:** `email_alerts` (boolean), `push_alerts` (boolean), `handover_only` (boolean).
- **Usage:** "Stop emailing me every time someone messages us, just email on handover." -> call `manage_notifications(email_alerts=true, handover_only=true)`.
