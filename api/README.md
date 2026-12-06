# API Endpoints Documentation

## Consolidated Utilities (`/api/utils`)

Multi-purpose endpoint combining low-traffic utilities to stay within Vercel's 12-function limit.

### Keep Warm
Pings critical functions to prevent cold starts.

```bash
GET /api/utils?action=keep-warm
```

**Response:**
```json
{
  "status": "ok",
  "timestamp": "2026-03-07T14:30:00.000Z",
  "totalTime": "1234ms",
  "results": {
    "dashboard_agent_generate": "✅ 456ms"
  }
}
```

---

### MCP Health Check
Checks MCP gateway connectivity and health.

```bash
GET /api/utils?action=mcp-health
Authorization: Bearer <jwt>
```

**Response:**
```json
{
  "status": "healthy",
  "providers": 3,
  "total_tools": 42
}
```

---

### Sentiment Analytics
Retrieves sentiment statistics for a Facebook page.

```bash
GET /api/utils?action=sentiment&pageId=<page_id>
Authorization: Bearer <jwt>
```

**Response:**
```json
{
  "counts": { "positive": 45, "neutral": 30, "negative": 25, "total": 100 },
  "percentages": { "positive": 45, "neutral": 30, "negative": 25 },
  "dominantSentiment": "positive"
}
```

---

### User Profile
Fetches Facebook user profile information.

```bash
GET /api/utils?action=user-profile&pageId=<page_id>&psid=<psid>
Authorization: Bearer <jwt>
```

**Response:**
```json
{
  "id": "123456789",
  "name": "John Doe",
  "profile_pic": "https://..."
}
```

---

### Clear Chat History
Deletes all chat logs for a specific user.

```bash
DELETE /api/utils?action=clear-history
Authorization: Bearer <jwt>
Content-Type: application/json

{
  "pageId": "page_123",
  "userId": "user_456"
}
```

**Response:**
```json
{
  "success": true,
  "deletedCount": 42,
  "message": "Cleared 42 messages"
}
```

---

## Core Endpoints

### AI Chat Webhook
Facebook Messenger webhook for incoming messages.

```bash
POST /api/ai-chat/webhook
```

---

### Dashboard Agent

#### Generate
AI response generation endpoint.

```bash
POST /api/dashboard_agent/generate
```

#### MCP Bridge
Model Context Protocol tool execution.

```bash
POST /api/dashboard_agent/mcp
```

#### Text-to-Speech
Voice synthesis endpoint.

```bash
POST /api/dashboard_agent/tts
```

#### Live Token
Ephemeral token generation for Gemini Live API.

```bash
POST /api/dashboard_agent/live-token
```

#### Smart Chips
Context-aware action suggestions.

```bash
POST /api/dashboard_agent/smart-chips
```

---

### Messenger

#### Urgent Protocol
Admin-triggered urgent customer outreach.

```bash
POST /api/messenger/urgent-protocol
```

---

### Tool Approvals
MCP tool approval queue management.

```bash
GET/POST /api/tool-approvals
```

---

## Function Count: 10/12 ✅

Staying under Vercel Hobby plan limit by consolidating utilities.
