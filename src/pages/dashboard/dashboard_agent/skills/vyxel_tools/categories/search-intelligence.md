# 🔎 Search Intelligence (8 tools)

Powered by SearXNG — the world's most powerful open-source metasearch engine — Search Intelligence lets you search **200+ search engines simultaneously** across **11 categories** with a single query. Every search fans out to Google, DuckDuckGo, Bing, Brave, Startpage, Wikipedia, ArXiv, GitHub, Reddit, YouTube, and 190+ more sources, merging and deduplicating results for maximum coverage. Built-in failover across 10 curated public SearXNG instances ensures near-100% uptime with zero API keys or hosting costs.

## 🎯 TRIGGER DETECTION — When to use Search Intelligence

**USE SEARCH INTELLIGENCE WHEN THE USER:**
- Asks to **search**, **find**, **look up**, **google**, **research**, or **discover** any topic
- Wants **latest news**, **current events**, **breaking updates**, or **trending** information
- Needs **academic papers**, **research**, **studies**, **scientific publications**
- Asks about **code**, **packages**, **libraries**, **frameworks**, **documentation**, **Stack Overflow**
- Wants to find **images**, **photos**, **stock photos**, **illustrations**, **icons**
- Asks to search **social media**, **Reddit**, **HackerNews**, **Mastodon**, **discussions**
- Needs **video** recommendations, **YouTube** searches, **tutorials**, **clips**
- Asks about **places**, **locations**, **addresses**, **maps**, **directions**
- Wants to **compare** products, services, or information from multiple sources
- Needs **real-time info** that isn't in your training data (prices, events, releases)
- Says "what's happening with...", "find me...", "search for...", "what does the internet say about..."

**DO NOT USE** when the user wants to read a specific URL they already have → use Web Intelligence (`vyxel_read_page`) instead.

## 🌟 Best Practices & Pro Tips

- **Default to `vyxel_web_search`** for any general lookup, research, or "find me" request. It hits 20+ engines simultaneously (Google, Bing, DDG, Brave, Startpage, Wikipedia, WolframAlpha).
- **Use `vyxel_news_search`** whenever the user asks about current events, breaking news, latest updates, or "what's happening". Hits 15+ news sources (Google News, Bing News, Reuters, Yahoo News).
- **Use `vyxel_science_search`** for academic queries — papers, citations, medical research, physics, math. Searches ArXiv, PubMed, Google Scholar, Semantic Scholar, CrossRef, OpenAlex.
- **Use `vyxel_it_search`** for code, dev tools, packages, or debugging help. Searches GitHub, StackOverflow, npm, PyPI, crates.io, Docker Hub, MDN, Arch Wiki simultaneously.
- **Use `vyxel_image_search`** to find images, stock photos, illustrations, icons. Searches Unsplash, Pexels, Flickr, Openverse, Google Images, DeviantArt, Pinterest, Pixabay.
- **Use `vyxel_video_search`** for video content across YouTube, Dailymotion, Vimeo, PeerTube, Rumble, Odysee.
- **Use `vyxel_social_search`** for social discussions — Reddit threads, HN discussions, Mastodon posts, Lemmy communities.
- **Use `vyxel_maps_search`** for places, businesses, addresses, geographic locations via OpenStreetMap and Photon.
- **Chain with Web Intelligence:** Search → find relevant URL → `vyxel_read_page` for full content. This is the ultimate research pipeline.
- **Time filtering:** Use `time_range` parameter (`day`, `week`, `month`, `year`) to narrow results to recent content.
- **Pagination:** Use `page` parameter to get more results beyond the first page.

---

## 🛠️ Tools Detail

### 1. `vyxel_web_search`
The universal search engine. Aggregates results from **20+ web engines** simultaneously: Google, DuckDuckGo, Bing, Brave, Startpage, Qwant, Yahoo, Yandex, Baidu, Mojeek, Wikipedia, Wikidata, WolframAlpha, and more. Returns merged, deduplicated results ranked by relevance.

- **Parameters:** `query` (required), `language`, `time_range` (day/week/month/year), `max_results` (default: 10), `page`
- **Trigger keywords:** search, find, look up, google, research, what is, who is, discover, explore
- **Usage:** "Search for the best React state management libraries in 2026" → `vyxel_web_search`

---

### 2. `vyxel_news_search`
Real-time news aggregator pulling from **15+ news engines**: Google News, DuckDuckGo News, Bing News, Brave News, Qwant News, Startpage News, Yahoo News, Wikinews, Reuters, Tagesschau, Mojeek News, Naver News, and more.

- **Parameters:** `query` (required), `language`, `time_range`, `max_results` (default: 10), `page`
- **Trigger keywords:** news, latest, breaking, headlines, current events, what's happening, updates, trending
- **Usage:** "What's the latest news about OpenAI?" → `vyxel_news_search`

---

### 3. `vyxel_image_search`
Visual search across **30+ image sources**: Google Images, DuckDuckGo Images, Bing Images, Flickr, Unsplash, Openverse, DeviantArt, Pinterest, Pexels, Adobe Stock, Pixabay, ArtStation, Wikimedia Commons, SVGRepo, and more.

- **Parameters:** `query` (required), `language`, `max_results` (default: 8)
- **Trigger keywords:** images, photos, pictures, stock photos, illustrations, icons, visual, gallery
- **Usage:** "Find images of northern lights in Iceland" → `vyxel_image_search`

---

### 4. `vyxel_video_search`
Video discovery across **20+ video platforms**: YouTube, Google Videos, DuckDuckGo Videos, Bing Videos, Dailymotion, Vimeo, PeerTube, SepiaSearch, Rumble, Odysee, Piped, Wikimedia Commons Videos, and more.

- **Parameters:** `query` (required), `language`, `time_range`, `max_results` (default: 10), `page`
- **Trigger keywords:** video, YouTube, tutorial, watch, clip, film, documentary, how-to video
- **Usage:** "Find a video tutorial on Kubernetes deployment" → `vyxel_video_search`

---

### 5. `vyxel_science_search`
Academic and research search across **10+ scientific databases**: Google Scholar, ArXiv, PubMed, Semantic Scholar, OpenAlex, CrossRef, OpenAIRE Datasets, OpenAIRE Publications, PDBe, Wikispecies, and more.

- **Parameters:** `query` (required), `language`, `max_results` (default: 10), `page`
- **Trigger keywords:** paper, research, study, academic, scientific, journal, citation, publication, arxiv, pubmed, scholar
- **Usage:** "Find recent papers on transformer attention mechanisms" → `vyxel_science_search`

---

### 6. `vyxel_it_search`
Developer and technology search across **30+ dev sources**: GitHub, GitLab, Codeberg, StackOverflow, AskUbuntu, SuperUser, Docker Hub, npm, PyPI, crates.io, Hex, Packagist, RubyGems, Pub.dev, Lib.rs, MDN, Arch Linux Wiki, HackerNews, Lobste.rs, NVD (security vulnerabilities), and more.

- **Parameters:** `query` (required), `language`, `max_results` (default: 10), `page`
- **Trigger keywords:** code, package, library, framework, API, SDK, bug, error, npm, pip, crate, docker, stackoverflow, github, documentation, CVE, vulnerability
- **Usage:** "Find the best Node.js ORMs for PostgreSQL" → `vyxel_it_search`

---

### 7. `vyxel_social_search`
Social media and community search across **10+ platforms**: Reddit, HackerNews, Lemmy (posts/comments/communities/users), Mastodon (users/hashtags), Tootfinder, Lobste.rs, 9gag, and more.

- **Parameters:** `query` (required), `language`, `time_range`, `max_results` (default: 10), `page`
- **Trigger keywords:** reddit, discussion, community, social, forum, thread, opinion, what people think, mastodon, fediverse, hackernews
- **Usage:** "What are people on Reddit saying about the new iPhone?" → `vyxel_social_search`

---

### 8. `vyxel_maps_search`
Location and maps search: OpenStreetMap, Photon geocoder, Apple Maps. Find places, businesses, addresses, and geographic coordinates.

- **Parameters:** `query` (required), `language`, `max_results` (default: 10)
- **Trigger keywords:** location, place, address, map, directions, where is, nearby, find a place, restaurant, hotel, business
- **Usage:** "Find Japanese restaurants near Times Square NYC" → `vyxel_maps_search`
