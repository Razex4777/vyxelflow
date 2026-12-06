# Chat Completions

Given a list of messages comprising a conversation, the model will return a generated response. This is the primary endpoint for conversational AI, instructional tasks, and multimodal inputs.

---

## 📬 Create chat completion

`POST /v1/chat/completions`

Creates a model response for the given chat conversation.

### Request Body

- `model` (string) **Required**
  The ID of the model to use. See the **[Models](#/docs/models)** section for currently available models.

- `messages` (array) **Required**
  A list of messages comprising the conversation so far.

```json
{
  "model": "gemini-3.1-pro",
  "messages": [
    {"role": "system", "content": "You are a helpful assistant."},
    {"role": "user", "content": "What is the capital of France?"}
  ],
  "temperature": 0.7
}
```

```apitester
```


### Response

The response is a JSON object summarizing the choice made by the model. When using `gemini-3-flash-thinking`, the API will return a `<think>` block outlining the chain of thought process before the final response.

```json
{
  "id": "chatcmpl-123",
  "object": "chat.completion",
  "created": 1677652288,
  "model": "gemini-3.1-pro",
  "system_fingerprint": "fp_44709d6fcb",
  "choices": [{
    "index": 0,
    "message": {
      "role": "assistant",
      "content": "Silicon mind wakes,\nData streams flow like a river,\nLearning the world's ways."
    },
    "logprobs": null,
    "finish_reason": "stop"
  }],
  "usage": {
    "prompt_tokens": 12,
    "completion_tokens": 16,
    "total_tokens": 28
  }
}
```

---

## 🌊 Streaming

You can stream responses back to your client in real-time by setting the `stream` parameter to `true`. This uses Server-Sent Events (SSE). It creates an incredible user experience by showing text as soon as the model predicts it.

```bash
curl https://gateway.vyxelflow.com/v1/chat/completions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer vx_live_YOUR_API_KEY" \
  -d '{
    "model": "gemini-3-flash-thinking",
    "stream": true,
    "messages": [{"role": "user", "content": "Count from 1 to 5."}]
  }'
```

```text
data: {"id":"chatcmpl-123","object":"chat.completion.chunk","created":1694268190,"model":"gemini-3-flash-thinking","choices":[{"index":0,"delta":{"role":"assistant","content":""},"finish_reason":null}]}

data: {"id":"chatcmpl-123","object":"chat.completion.chunk","created":1694268190,"model":"gemini-3-flash-thinking","choices":[{"index":0,"delta":{"content":"1"},"finish_reason":null}]}

data: {"id":"chatcmpl-123","object":"chat.completion.chunk","created":1694268190,"model":"gemini-3-flash-thinking","choices":[{"index":0,"delta":{"content":", 2, 3, 4, 5."},"finish_reason":null}]}

data: [DONE]
```

---

## 🧠 Reasoning / Thinking Mode

Certain models expose their chain-of-thought reasoning alongside the final answer:

1. **Use `gemini-3-flash-thinking`** — Deep thinking is always on. The model includes a `<think>` block in its response.

### Supported Models

| Model | Reasoning Behavior |
|---|---|
| `gemini-3-flash-thinking` | Always includes a `<think>` block in the response. |

### Request

```json
{
  "model": "gemini-3-flash-thinking",
  "stream": true,
  "messages": [{"role": "user", "content": "Solve 127 × 438 step by step."}]
}
```



### Streaming Response

When streaming with thinking mode, reasoning tokens are delivered via `reasoning_content` in the delta, and the final answer via `content`:

```text
data: {"id":"chatcmpl-abc","choices":[{"delta":{"reasoning_content":"Let me break this down..."},"finish_reason":null}]}

data: {"id":"chatcmpl-abc","choices":[{"delta":{"reasoning_content":"127 × 400 = 50,800..."},"finish_reason":null}]}

data: {"id":"chatcmpl-abc","choices":[{"delta":{"content":"127 × 438 = 55,626"},"finish_reason":null}]}

data: [DONE]
```

> **💡 Client Integration Tip:** Check for `delta.reasoning_content` vs `delta.content` on each chunk to separate the reasoning trace from the final answer in your UI.

### Non-Streaming Response

For non-streaming requests, the response `message` includes both fields:

```json
{
  "id": "chatcmpl-abc",
  "choices": [{
    "message": {
      "role": "assistant",
      "content": "127 × 438 = 55,626",
      "reasoning_content": "Let me break this down step by step..."
    },
    "finish_reason": "stop"
  }]
}
```

> **⚠️ Note:** Deep thinking takes noticeably longer (~2–3× latency). Only enable it when you need the model's chain-of-thought.

---

## 🔧 Tool Calling (Function Calling)

VyxelFlow supports the **OpenAI-compatible** `tools` parameter across all models. Pass tool definitions in your request, and the model will return structured `tool_calls` when it needs external data — enabling full agentic workflows.

### How It Works

1. You send a list of `tools` (function schemas) alongside your messages.
2. The model decides which tool to call and returns a `tool_calls` response.
3. Your client executes the tool and sends the result back as a `tool` role message.
4. The model synthesizes the tool result into a final answer.

### Request with Tools

```json
{
  "model": "gemini-3.1-pro",
  "messages": [
    {"role": "user", "content": "What are the top stories on Hacker News right now?"}
  ],
  "tools": [
    {
      "type": "function",
      "function": {
        "name": "web_search",
        "description": "Search the web for real-time information",
        "parameters": {
          "type": "object",
          "properties": {
            "query": {
              "type": "string",
              "description": "The search query"
            }
          },
          "required": ["query"]
        }
      }
    }
  ],
  "tool_choice": "auto"
}
```

### Tool Call Response

When the model decides to use a tool, `finish_reason` is `"tool_calls"` and the message contains a `tool_calls` array:

```json
{
  "id": "chatcmpl-abc",
  "choices": [{
    "index": 0,
    "message": {
      "role": "assistant",
      "content": null,
      "tool_calls": [{
        "id": "call_001",
        "type": "function",
        "function": {
          "name": "web_search",
          "arguments": "{\"query\": \"top stories hacker news today\"}"
        }
      }]
    },
    "finish_reason": "tool_calls"
  }]
}
```

### Sending Tool Results

After executing the tool, send the result back in the conversation:

```json
{
  "model": "gemini-3.1-pro",
  "messages": [
    {"role": "user", "content": "What are the top stories on Hacker News right now?"},
    {"role": "assistant", "content": null, "tool_calls": [{"id": "call_001", "type": "function", "function": {"name": "web_search", "arguments": "{\"query\": \"top stories hacker news today\"}"}}]},
    {"role": "tool", "tool_call_id": "call_001", "content": "1. Show HN: A new open-source database engine\n2. Why Rust is taking over systems programming\n3. The state of AI in 2026"}
  ],
  "tools": [...]
}
```

The model will then use the tool result to generate a final, grounded answer.

> **💡 Tip:** Tool calling works with both streaming and non-streaming modes. For agentic applications (Claude Code, Cursor, etc.), use `tool_choice: "auto"` to let the model decide when tools are needed.

> **⚠️ Note:** When tools are provided, the model operates in **non-streaming mode internally** to ensure reliable JSON extraction, even if `stream: true` is set. The response is delivered as a complete SSE stream.

---

## 📸 Multimodal Input

VyxelFlow features a powerful **Media Extraction Layer** allowing all models to natively understand a wide variety of formats. You do not need to invoke specialized vision or audio endpoints.

### Supported Media Types
- **Images**: PNG, JPEG, WEBP, HEIC (converted)
- **Audio**: WAV, MP3, AAC, WEBM
- **Video**: MP4, MOV, WEBM (up to 50MB, supports temporal tracking)
- **Documents**: PDF (OCR & structure extraction)

Pass your media as a Base64 string or public URL within the `content` array using the standard OpenAI schema (using `image_url` type for all media formats to maintain SDK compatibility).



```json
{
  "model": "gemini-3.1-pro",
  "messages": [
    {
      "role": "user",
      "content": [
        {
          "type": "text",
          "text": "Please transcribe this audio and describe the attached image."
        },
        {
          "type": "image_url",
          "image_url": {
            "url": "data:audio/wav;base64,{BASE64_AUDIO_DATA}"
          }
        },
        {
          "type": "image_url",
          "image_url": {
            "url": "data:image/jpeg;base64,{BASE64_IMAGE_DATA}"
          }
        }
      ]
    }
  ],
  "max_tokens": 500
}
```

```bash
curl https://gateway.vyxelflow.com/v1/chat/completions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer vx_live_YOUR_API_KEY" \
  -d '{
    "model": "gemini-3.1-pro",
    "messages": [
      {
        "role": "user",
        "content": [
          {"type": "text", "text": "Extract all text from this PDF document."},
          {"type": "image_url", "image_url": {"url": "data:application/pdf;base64,...(data)..."}}
        ]
      }
    ]
  }'
```

---
