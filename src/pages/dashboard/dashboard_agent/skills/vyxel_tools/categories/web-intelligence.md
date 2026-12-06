# 🌐 Web Intelligence (7 tools)

Powered by our edge-deployed Scrapling infrastructure, Web Intelligence gives you the ability to read, extract, and monitor literally any public website instantly. It supports lightning-fast HTTP parsing, browser-based React SPA rendering, and undetectable stealth scraping to bypass bot protections (like Cloudflare Turnstile, DataDome, and Akamai). 

## 🌟 Best Practices & Pro Tips
- **The Speed Hierarchy:** ALWAYS attempt `vyxel_read_page` or `vyxel_bulk_read` first. It executes via pure HTTP and returns within 1-2 seconds. Only escalate to `vyxel_scrape` (a real browser) if the website is empty or says "Enable JavaScript to view". Only escalate to `vyxel_stealth_scrape` if the website returns 403 Forbidden or explicitly throws a Cloudflare/CAPTCHA challenge error.
- **Precision Extraction:** Instead of downloading the *entire* Wikipedia page or a massive documentation site, use the `css_selector` argument to pinpoint exactly what you need. `css_selector="main article"` or `div.pricing-table`. This saves your own context window from clutter and reduces LLM latency.
- **Bulk Comparison:** To answer complex prompts like "Compare Stripe's payment API docs with Square's", use `vyxel_bulk_read` with both URLs. The server will fetch them concurrently, saving you multiple tool calls. If both are SPAs, use `vyxel_bulk_scrape`. Do not exceed 5 URLs per bulk scrape.

---

## 🛠️ Tools Detail

### 1. `vyxel_read_page`
Our fastest tool. Reads any standard website (blogs, news, Wikipedia, static docs) and converts the HTML into clean Markdown text seamlessly.

- **Parameters:** `url`, `css_selector` (optional), `extraction_type` (markdown | html | text, default: markdown), `main_content_only` (default true to strip navbars and footers).
- **Usage:** "Read the latest techcrunch article on AI." -> pass `url`. 

---

### 2. `vyxel_bulk_read`
Simultaneously fetches up to 10 HTTP URLs concurrently.

- **Parameters:** `urls` (Array of Strings).
- **Usage:** "Check these three GitHub repos and tell me which one is actively maintained." -> pass all three URLs.

---

### 3. `vyxel_scrape`
Opens a real Chromium browser to fully execute JavaScript before extracting content.

- **Parameters:** `url`, `css_selector` (optional), `wait_selector` (optional - extremely useful).
- **Wait Selectors:** If you scrape a React SPA that takes 3 seconds to load product data, provide `wait_selector=".product-price"`. The Scrapling engine will hold the browser open until that element appears before extracting the Markdown.
- **Usage:** "Scrape this dynamic Binance trading chart data..."

---

### 4. `vyxel_bulk_scrape`
Concurrently opens browsers for multiple JS-heavy pages.

- **Usage:** Same as `vyxel_scrape`, but passing an array of `urls`. 
  *Warning:* Max 5 URLs. Browser concurrency is heavy. Do not spam this unless necessary.

---

### 5. `vyxel_stealth_scrape`
Our absolute most advanced tool. When normal scraping returns a 403, "Access Denied", or a "Checking your browser..." Cloudflare interstitial screen, use this. It spins up an auto-solving, undetectable browser with fingerprint spoofing.

- **Parameters:** `url`, `solve_cloudflare` (default true - handles turnstile/interstitials).
- **Usage:** "Pull the flight prices from Ryanair / Kayak." -> These sites use aggressive bot protection. Normal scrape will fail instantly with a 403 bot error. Use `stealth_scrape`. The backend engine will pass the puzzle and return the data.

---

### 6. `vyxel_bulk_stealth_scrape`
Concurrently stealth-scrapes multiple highly protected URLs.

- **Parameters:** `urls` (Array of strings, max 3 recommended).
- **Usage:** "Compare the prices of these 3 sneakers on StockX." -> pass array of StockX URLs (which are heavily protected).
