# Quick Start

Welcome to the **VyxelFlow API**. Our gateway delivers enterprise-grade access to the world's most powerful AI models — **Gemini 3.1 Pro** and **Gemini 3 Flash Thinking** from Google, plus **DeepSeek V4** and **DeepSeek V4 Reasoner** — all through a single, unified endpoint.

The API is fully **OpenAI-compatible**, meaning you can seamlessly drop our endpoint and keys into your existing SDKs, libraries, or curl scripts with zero configuration changes.

All Gemini models natively support **multimodal inputs** — text, images, video, audio, and PDFs — right out of the box. DeepSeek models excel at code generation and deep chain-of-thought reasoning.

---

## 🚀 Base URL

All requests must be made over HTTPS. The base URL for the API is:

```text
https://gateway.vyxelflow.com/v1
```

## 🔑 Authentication

Every request requires an API key passed via the `Authorization` header.

```bash
curl https://gateway.vyxelflow.com/v1/models \
  -H "Authorization: Bearer vx_live_YOUR_API_KEY"
```

*Don't have an API key? Go to your **[API Keys](/gateway/keys)** dashboard to generate one.*

## ⚡ First Request

Let's create your first chat completion using the industry-standard `/v1/chat/completions` endpoint. This example asks the model to introduce itself.

```bash
curl https://gateway.vyxelflow.com/v1/chat/completions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer vx_live_YOUR_API_KEY" \
  -d '{
    "model": "gemini-3.1-pro",
    "messages": [
      {
        "role": "user",
        "content": "Hello! Introduce yourself in one sentence."
      }
    ]
  }'
```

You should receive a JSON response similar to:

```json
{
  "id": "chatcmpl-a1b2c3d4",
  "object": "chat.completion",
  "created": 1711234567,
  "model": "gemini-3.1-pro",
  "choices": [
    {
      "index": 0,
      "message": {
        "role": "assistant",
        "content": "Hello! I am a highly capable AI assistant powered by Gemini 3.1 Pro, here to help you solve complex problems and answer your questions."
      },
      "finish_reason": "stop"
    }
  ],
  "usage": {
    "prompt_tokens": 14,
    "completion_tokens": 28,
    "total_tokens": 42
  }
}
```

## 🧪 Try DeepSeek

Switch the model to `deepseek-chat` for fast code generation, or `deepseek-reasoner` for complex reasoning tasks:

```bash
curl https://gateway.vyxelflow.com/v1/chat/completions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer vx_live_YOUR_API_KEY" \
  -d '{
    "model": "deepseek-chat",
    "messages": [
      {
        "role": "user",
        "content": "Write a Python function that checks if a number is prime."
      }
    ]
  }'
```

---

## 📚 What's Next?

Get familiar with the core components of the VyxelFlow API:
- Learn about secure **[Authentication](#/docs/authentication)** practices.
- Compare available **[Models](#/docs/models)** to pick the right one for your use case.
- Check out the **[Chat Completions](#/docs/chat-completions)** endpoint to learn about streaming and advanced parameters.
