# AI API Providers

Verified 2026-12-28 against each company's official API documentation.
Study Buddy Settings: select provider, paste API key, **Check, Connect and Save**.
The check sends one tiny generation call. Keys stay on the device only.

| Provider | Base URL | Auth | Chat endpoint | Models list | Default model |
|---|---|---|---|---|---|
| Cerebras | `https://api.cerebras.ai/v1` | `Authorization: Bearer` | `POST /chat/completions` | `GET /models` | `qwen-3.8-27b` |
| OpenAI | `https://api.openai.com/v1` | `Authorization: Bearer` | `POST /chat/completions` | `GET /models` | `gpt-6-luna` |
| Anthropic Claude | `https://api.anthropic.com` | `x-api-key` + `anthropic-version: 2026-10-21` | `POST /v1/messages` | `GET /v1/models` | `claude-haiku-5-5` |
| Google Gemini | `https://generativelanguage.googleapis.com/v1beta` | `x-goog-api-key` header | `POST /models/{model}:generateContent` | `GET /v1beta/models` | `gemini-helium` |
| Groq | `https://api.groq.com/openai/v1` | `Authorization: Bearer` | `POST /chat/completions` | `GET /models` | `openai/gpt-oss-20b` |
| OpenRouter | `https://openrouter.ai/api/v1` | `Authorization: Bearer` | `POST /chat/completions` | `GET /models` | `openai/gpt-4o-mini` |
| Together AI | `https://api.together.ai/v1` | `Authorization: Bearer` | `POST /chat/completions` | `GET /models` | `Qwen/Qwen3.5-9B` |
| Mistral | `https://api.mistral.ai/v1` | `Authorization: Bearer` | `POST /chat/completions` | `GET /models` | `mistral-small-latest` |
| DeepSeek | `https://api.deepseek.com` (no `/v1`) | `Authorization: Bearer` | `POST /chat/completions` | `GET /models` | `deepseek-flash` |
| xAI Grok | `https://api.x.ai/v1` | `Authorization: Bearer` | `POST /chat/completions` | `GET /models` | `grok-4.7` |
| NVIDIA NIM | `https://integrate.api.nvidia.com/v1` | `Authorization: Bearer` | `POST /chat/completions` | catalog rotates, test call | `nvidia/llama-3.1-70b-instruct` |
| Ollama (local) | `http://localhost:11434/v1` | none locally | `POST /chat/completions` | `GET /models` | your pulled tag |
| LM Studio (local) | `http://localhost:1234/v1` | none by default | `POST /chat/completions` | `GET /models` | your loaded model |
| Custom | your OpenAI-compatible URL | `Authorization: Bearer` if required | `POST /chat/completions` | provider dependent | your model |

Notes from the official docs:

- OpenAI, Groq and OpenRouter prefer `max_completion_tokens` over the
  deprecated `max_tokens`; Study Buddy sends it for those three.
- OpenRouter attribution headers `HTTP-Referer` and `X-OpenRouter-Title`
  are optional; Study Buddy sends both.
- Anthropic: system prompt is a top-level `system` field, `max_tokens` is
  required, and temperature fields are rejected on the current API version.
- Gemini: key goes in the `x-goog-api-key` header, never in the URL.
  `generateContent` is the legacy surface; Interactions is the new default.
- Retired IDs removed: Cerebras `llama-3.3-70b`, Groq Llama IDs
  (Enterprise only now), DeepSeek `deepseek-chat` / `deepseek-reasoner`,
  xAI `grok-2-latest` / `grok-3`. Saved retired models migrate on load.
- Ollama: cross-origin browser calls need `OLLAMA_ORIGINS`. LM Studio:
  enable CORS in server settings for browser-origin apps.
- Model catalogs rotate. The picker also accepts a custom model name, and
  the check call proves the exact model before saving.

## Official documentation

- Cerebras: https://inference-docs.cerebras.ai/quickstart.md ,
  https://inference-docs.cerebras.ai/models/overview.md ,
  https://inference-docs.cerebras.ai/api-reference/authentication.md
- OpenAI: https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create
- Anthropic: https://platform.claude.com/docs/en/api/overview ,
  https://platform.claude.com/docs/en/about-claude/models/overview ,
  https://platform.claude.com/docs/en/api/versioning
- Gemini: https://aistudio.google.com/api-reference ,
  https://aistudio.google.com/docs/latest-model ,
  https://ai.google.dev/api/models
- Groq: https://console.groq.com/docs/openai ,
  https://console.groq.com/docs/models
- OpenRouter: https://openrouter.ai/docs/quickstart ,
  https://openrouter.ai/docs/api/api-reference/chat/create-a-chat-completion
- Together AI: https://docs.together.ai/docs/inference/openai-compatibility ,
  https://docs.together.ai/docs/inference/recommended-models
- Mistral: https://docs.mistral.ai/api/endpoint/chat ,
  https://docs.mistral.ai/inference/model-selection
- DeepSeek: https://api-docs.deepseek.com/quick_start/pricing ,
  https://api-docs.deepseek.com/api/create-chat-completion/ ,
  https://api-docs.deepseek.com/api/list-models/
- xAI: https://docs.grok.com/developers/quickstart ,
  https://docs.grok.com/developers/models
- NVIDIA NIM: https://docs.api.nvidia.com/nim/reference/llm-apis ,
  https://build.nvidia.com/llms.txt
- Ollama: https://docs.ollama.com/api/openai-compatibility
- LM Studio: https://lmstudio.ai/docs/developer/openai-compat ,
  https://lmstudio.ai/docs/developer/core/server/settings
