# Rate Limits & Errors

To ensure fair usage and protect our shared infrastructure, the VyxelFlow API restricts the number of concurrent requests and total data transferred per organization. Rate limits are evaluated continuously across all keys in your organization.

If you consistently hit rate limits, you may need to upgrade your tier or optimize your payload sizes.

---

## 🚦 Current Limits

Rate limits are enforced **per-model, per-plan**. Each plan tier grants different RPM (Requests Per Minute) allowances:

### Google Gemini Models

| Model | Starter | Lite | Pro | Business |
| --- | --- | --- | --- | --- |
| `gemini-3-flash-thinking` | 15 RPM | 30 RPM | 60 RPM | 120 RPM |
| `gemini-3.1-pro` | 5 RPM | 10 RPM | 20 RPM | 40 RPM |

### DeepSeek Models

| Model | Starter | Lite | Pro | Business |
| --- | --- | --- | --- | --- |
| `deepseek-chat` | 10 RPM | 20 RPM | 40 RPM | 80 RPM |
| `deepseek-reasoner` | 5 RPM | 10 RPM | 20 RPM | 40 RPM |

*Every new organization starts on the **Starter** plan with free credits. Upgrade to unlock higher throughput.*

## 🚧 Status Codes

If your request fails or is throttled, you'll receive a standard HTTP status code and a JSON payload detailing the error.

| Status Code | Type | Description |
| --- | --- | --- |
| **400** | `invalid_request_error` | The request format was invalid (e.g., missing parameters, malformed JSON). |
| **401** | `invalid_authentication` | You provided an invalid, expired, or missing API key. |
| **403** | `unauthorized_access` | Your key lacks the proper permissions, or your IP has been blocked. |
| **429** | `rate_limit_exceeded` | You have exceeded your rate limit. See headers for retry-after information. |
| **500** | `server_error` | An internal error occurred strictly on our backend servers. |
| **502** | `upstream_error` | The upstream AI provider returned an error. Retry with exponential backoff. |
| **503** | `engine_overloaded` | Our AI engine is currently overloaded. Please retry with exponential backoff. |

## 📦 Error Payload Example

When an error occurs, the API will return a JSON object with an `error` field detailing the issue. This conforms exactly to OpenAI client expectations, causing their SDKs to throw native language errors instead of crashing.

```json
{
  "error": {
    "message": "You exceeded your current quota, please check your plan and billing details.",
    "type": "insufficient_quota",
    "param": null,
    "code": "quota_exceeded"
  }
}
```
