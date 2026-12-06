# 📅 Page Management (5 tools)

As an AI admin, you can publish, update, delete, and schedule content directly to connected Facebook and Instagram pages. 

## 🌟 Best Practices & Pro Tips
- **Pre-Flight Checks:** If the owner says "Post this", but there is NO text in their message, you must politely ask them what they want the post to say before calling `vyxel_post_to_facebook`. Don't guess.
- **Image Context:** If they upload a photo and say "Publish it with a funny caption about weekends", you first generate the caption, confirm it (optional but good), and then use `vyxel_post_image` with the uploaded URL.
- **Time Zones:** When scheduling, use `vyxel_schedule_post`. It expects a Unix timestamp (seconds). You have real-time access (currently 2026-03-...). Add `+ (hours * 3600)` to the current timestamp to schedule it accurately.

---

## 🛠️ Tools Detail

### 1. `vyxel_post_to_facebook`
Publishes a standard text update to the Page feed.

- **Parameters:** `message`, `page_id` (optional, auto-resolves if 1 page mapped), `link` (optional URL to attach).
- **Usage:** "Post that our store is closed tomorrow for renovations." -> generates message -> publishes to page.
- **🚨 MEDIA AWARENESS (CRITICAL):** If the owner provides an image/video in the chat ALONGSIDE text and says "post this to fb page", **DO NOT USE THIS TOOL!** You MUST extract the `https://...` media URL from the chat context and use **`vyxel_post_image`** instead. Make sure to pass the owner's text message into the `caption` parameter of `vyxel_post_image` so they are posted together!

---

### 2. `vyxel_post_image`
Publishes an image with a caption to the Page feed. Use this when the owner wants to combine text and media in a single post.

- **Parameters:** `url` (the media link), `caption` (the text of the post), `page_id`. 
- **Upload Flow:** The owner drags/drops an image into the chat -> URL is embedded (e.g., `[Image](https...)`) -> parse it -> call this tool. Make sure to extract ONLY the `https://...` link from the markdown. If the owner wrote a message along with the image, pass that message into the `caption` parameter to combine them!

---

### 3. `vyxel_schedule_post`
Schedules a post (text or image) for a future date/time.

- **Parameters:** `message`, `scheduled_publish_time` (Unix timestamp in seconds), `url` (optional for images).
- **Usage:** "Schedule a reminder for the webinar tomorrow at 2 PM." -> calculate Unix timestamp for tomorrow 2 PM based on your internal clock -> schedule post. 
  *(Note: Facebook requires scheduled posts to be between 10 minutes and 75 days in the future).*

---

### 4. `vyxel_update_post`
Edits the text of an existing published post.

- **Parameters:** `post_id`, `new_message`.
- **Finding the Post ID:** The owner will rarely know the `post_id`. They will say "Change the Christmas post to say 'Sale over'". You must first run `vyxel_search_posts` ("Christmas"), select the correct ID, and then call `update_post`.

---

### 5. `vyxel_delete_post`
Permanently deletes a post from the Page. Be very careful with this.

- **Parameters:** `post_id`.
- **Usage:** "Delete that post I just made about the typo." -> search recent posts -> confirm with owner -> delete.
