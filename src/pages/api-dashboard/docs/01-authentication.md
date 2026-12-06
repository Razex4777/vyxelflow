# Authentication

Authenticate your account when using the API by including your secret API key in the request. You can manage your API keys in the Dashboard. Your API keys carry many privileges, so be sure to keep them secure!

Do not share your secret API keys in publicly accessible areas such as GitHub, client-side code, and so forth.

---

## 🔐 Using API Keys

Authentication to the API is performed via HTTP Bearer Auth. Provide your API key as the bearer token value in the `Authorization` header.

```bash
# Example Request
curl https://gateway.vyxelflow.com/v1/models \
  -H "Authorization: Bearer vx_live_YOUR_API_KEY"
```

All API requests must be made over HTTPS. Calls made over plain HTTP will fail. API requests without authentication will also fail.

## 🛡️ Key Formats

We use distinct prefixes to help you identify the environment your key belongs to:
- `vx_live_...` - Keys for production API usage.

## ⚠️ Security Best Practices

- **Environment Variables**: Always store your API keys in environment variables (`.env`) instead of hardcoding them into your source code.
- **Key Rotation**: If you suspect a key has been compromised, you can revoke it immediately from your **[API Keys](/gateway/keys)** dashboard and generate a new one.
- **Backend Only**: Never expose your live API key in a frontend application (React, Vue, iOS, Android). Always route requests through your own backend API.
