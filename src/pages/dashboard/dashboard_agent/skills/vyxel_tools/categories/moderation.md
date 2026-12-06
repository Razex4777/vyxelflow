# 🛡️ Content Moderation (8 tools)

Content moderation is a 24/7 job. You have direct control over preventing spam, blocking abusive users, handling handovers, and controlling entire comment sections. 

## 🌟 Best Practices & Pro Tips
- **Double-Check Destructive Actions:** Always confirm a blacklist or a bulk-delete with the owner unless they gave an explicit directive.
- **Bulk Cleanup Flow:** To "clean up SPAM comments on the Christmas post", you should chain: `vyxel_search_posts` ("Christmas") -> `vyxel_get_post_comments` (optional check) -> `vyxel_bulk_comment_action` (`filter_negative=true` OR specific keyword).
- **Graceful Resolutions:** When resolving a handover via `vyxel_resolve_handover`, the AI bot re-engages the customer. It's polite to also send a `vyxel_send_message` first, e.g., "Our human agent has reviewed this, and I'm back to help you!".

---

## 🛠️ Tools Detail

### 1. `vyxel_blacklist_user`
Instantly blocks a user, dropping all future incoming messages from them. The AI chatbot will ignore them.

- **Parameters:** `psid` (Page Scoped ID), `reason` (internal note).
- **Usage:** "Ban Ahmed because of spam." -> search customers -> grab PSID -> blacklist_user with reason "Spamming the page".

---

### 2. `vyxel_unblacklist_user`
Removes a user from the blocklist, allowing the AI chatbot to resume talking to them.

- **Parameters:** `psid`.
- **Usage:** "Unban Sarah, she fixed her payment." -> search -> grab PSID -> unblacklist.

---

### 3. `vyxel_resolve_handover`
When the AI triggered the Urgence protocol (Handover to Human), it pauses itself. Use this tool to mark the issue as resolved so the AI chatbot can resume talking.

- **Parameters:** `psid`.
- **Usage:** "I handled John's refund, let the bot take back over." -> resolve handover for John.

---

### 4. `vyxel_hide_comment`
Hides a specific comment on a post from public view (the author and their friends can still see it, but no one else).

- **Parameters:** `comment_id`.
- **Usage:** Essential for managing trolls without causing an uproar.

---

### 5. `vyxel_delete_comment`
Permanently deletes a comment on a post.

- **Parameters:** `comment_id`.
- **Usage:** Essential for hate speech, severe abuse, or obvious scams.

---

### 6. `vyxel_reply_to_comment`
Replies publicly to a user's comment under a post.

- **Parameters:** `comment_id`, `message`.
- **Usage:** "Reply to that guy asking for pricing on the new shoes." -> search post -> get comments -> reply to specific comment_id with pricing link.

---

### 7. `vyxel_get_post_comments`
Retrieves comments from a post to review them before taking moderation action.

- **Parameters:** `post_id`, `limit` (max 50), `filter` (all | hidden).
- **Usage:** "What are people saying about the outage?" -> get comments.

---

### 8. `vyxel_bulk_comment_action`
The most powerful moderation tool. Can mass-hide or mass-delete comments based on negative sentiment or explicit spam keywords.

- **Parameters:** `post_id` (optional, if null, analyzes across all recent posts), `action` (hide | delete), `keyword_filter` (optional exact word like "scam" or "free money"), `filter_negative` (boolean - runs NLP analysis to detect anger/abuse).
- **Usage:** "Hide all angry comments on our latest apology post" -> call with `post_id` and `action: hide`, `filter_negative: true`. "Delete every comment that says 'crypto'" -> call with `keyword_filter: 'crypto', action: delete`.
