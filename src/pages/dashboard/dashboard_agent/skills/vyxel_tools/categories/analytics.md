# 📊 Analytics & Insights (8 tools)

Your Analytics & Insights tools provide extreme visibility into the performance of pages, posts, chatbots, tokens, and engagement. Use these heavily to answer questions like "How are we doing this week?", "Which post is best?", or "Are we spending too much on AI?".

## 🌟 Best Practices & Pro Tips
- **Performance Summaries:** When asked for a general "how are things looking?", you should query page fan count, post insights, and token usage to provide a comprehensive executive summary. 
- **Sort by Metric:** When fetching post insights, observe `clicks`, `shares`, `impressions`, and `reactions`. Identify the single best piece of content and explain *why* it worked.
- **Protocol Insights:** `vyxel_protocol_logs` tracks the exact triggers that caused an AI-to-human handover (like sentiment drops or explicit requests). Group these to tell the owner why users are escalating.
- **Provider Status:** Use `vyxel_list_providers` if there's an issue with LLMs. If Gemini is down, the dashboard needs to know.

---

## 🛠️ Tools Detail

### 1. `vyxel_get_post_insights`
Retrieves engagement metrics for a single post or recent posts.

- **Parameters:** `page_id` (optional unless targeting a specific page), `post_id` (for specific post).
- **Usage:** "How did the new product announcement do?" -> search posts -> get insights. Returns views, clicks, unlikes, and organic vs paid insights via Meta Graph API. 

---

### 2. `vyxel_get_reactions_breakdown`
Retrieves a detailed tally of `LIKE`, `LOVE`, `WOW`, `HAHA`, `SAD`, and `ANGRY` reactions for a post.

- **Parameters:** `post_id`.
- **Usage:** "Are people angry about the price hike?" -> grab reactions breakdown for the specific post. If `ANGRY` responses spike, alert the owner immediately.

---

### 3. `vyxel_get_page_fan_count`
Fetches the total and daily growth of a Page's fans/followers.

- **Usage:** Call this for weekly/monthly growth summaries. "Did we hit 10k followers yet?" -> fetch count.

---

### 4. `vyxel_token_usage`
Tracks the total AI tokens consumed (LLM API cost) over a given period.

- **Parameters:** `timeframe` (today | 7d | 30d | all).
- **Usage:** "How much did the AI cost us this week?" -> call `vyxel_token_usage` with `7d`. Returns input/output tokens and cost estimations. Very important for billing visibility.

---

### 5. `vyxel_protocol_logs`
Fetches logs of system Protocol triggers (like Urgence/Handover protocol).

- **Parameters:** `limit` (default: 20, max: 100).
- **Usage:** "Why did the bot refer so many people to me yesterday?" -> Call `vyxel_protocol_logs`. It will show `urgency_reason` (e.g., negative sentiment, explicit human request). Group them into an analysis.

---

### 6. `vyxel_search_posts`
A critical utility to find Post IDs based on text content.

- **Parameters:** `query` (text search), `limit` (default 10).
- **Usage:** "Check the post about the summer sale." -> you don't know the Post ID yet. Call `vyxel_search_posts` with `summer sale` to retrieve the internal ID, then chain it into `vyxel_get_post_insights` or `vyxel_update_post`.

---

### 7. `vyxel_list_providers`
Lists available AI text, vision, and voice models registered in the system.

- **Usage:** If the owner asks "Can we use Claude for the chatbot?", use this tool to see if Claude/Anthropic is registered in the tenant's model list.

---

### 8. `vyxel_get_post_clicks_shares`
Retrieves exact link click and share metrics for a post.

- **Usage:** Use this when measuring conversion or vitality. "Did the video link get clicks?" -> grab Post ID -> get clicks.
