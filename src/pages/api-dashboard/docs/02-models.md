# Models

The VyxelFlow API gives you access to the world's most powerful AI models — **Gemini 3.1 Pro**, **Gemini 3 Flash Thinking** from Google, and **DeepSeek V4** from DeepSeek AI. We stripped out legacy models to ensure you're only building with state-of-the-art reasoning and speed.

All Google models are **natively multimodal** — they can process text, images, video, audio, and PDFs right out of the box. DeepSeek models excel at code generation and deep reasoning.

---

## 🧠 Gemini 3.1 Pro
Our flagship model. It offers unparalleled reasoning capabilities, deep logic, and massive context windows for complex tasks. It is exceptionally accurate at analyzing extensive documents, videos, and complex software systems.

**Model ID**: `gemini-3.1-pro`

- **Best for:** Complex coding, intricate logical problems, deep reasoning, long-form content generation, analyzing large PDFs or sweeping video files.
- **Context Window:** Up to 1 Million tokens.
- **Multimodal:** Yes (Text, Image, Video, Audio, Document/PDF).

## ⚡ Gemini 3 Flash Thinking
The new paradigm in blazing-fast execution paired with continuous chain-of-thought reasoning. It "thinks" before it speaks, providing Pro-level rationality at Flash-level speeds. Due to its transparent internal thoughts, it drastically reduces hallucination on complex analytical prompts.

**Model ID**: `gemini-3-flash-thinking`

- **Best for:** Real-time chat applications, fast code reviews, data extraction, immediate reasoning tasks, and high-volume API requests where latency matters.
- **Context Window:** Up to 1 Million tokens.
- **Multimodal:** Yes (Text, Image, Video, Document/PDF).

---

## 🔵 DeepSeek V4

DeepSeek's most capable general model. Excels at code generation, natural conversation, and complex problem-solving with high accuracy and fast inference speeds.

**Model ID**: `deepseek-chat`

- **Best for:** Code generation, rapid prototyping, general chat, translation, summarization, and fast Q&A workflows.
- **Context Window:** 128K tokens.
- **Multimodal:** Text only.

## 🟡 DeepSeek V4 Reasoner

Deep chain-of-thought reasoning mode. The model transparently reasons through problems step-by-step before providing its answer, dramatically improving accuracy on math, logic, and multi-step analytical tasks.

**Model ID**: `deepseek-reasoner`

- **Best for:** Complex math problems, logic puzzles, multi-step reasoning, code debugging, and analytical tasks requiring deep thought.
- **Context Window:** 128K tokens.
- **Multimodal:** Text only.
- **Special:** Emits `reasoning_content` in streaming responses.

---

## 🛠️ Model Aliases

For seamless integration with existing tools, we automatically resolve standard shorthand aliases to their latest respective versions.

| Provided Alias | Resolves To |
| --- | --- |
| `gemini-pro` | `gemini-3.1-pro` |
| `gemini-thinking` | `gemini-3-flash-thinking` |
| `gemini-flash` | `gemini-3-flash-thinking` |
| `gemini-3-flash` | `gemini-3-flash-thinking` |
| `gemini-3-pro` | `gemini-3.1-pro` |
| `gemini-3.0-pro` | `gemini-3.1-pro` |
| `gemini-3.0-flash` | `gemini-3-flash-thinking` |
| `deepseek` | `deepseek-chat` |
| `deepseek-think` | `deepseek-reasoner` |

*(Note: If you explicitly request older strings, we will internally route you to the upgraded model automatically.)*
